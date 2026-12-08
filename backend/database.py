import os

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

# SQLite database file — stored in your backend folder
SQLALCHEMY_DATABASE_URL = os.getenv("BREATHDX_DATABASE_URL", "sqlite:///./diabetes_monitoring.db")
database_url = make_url(SQLALCHEMY_DATABASE_URL)
if database_url.drivername in {"postgres", "postgresql"}:
    database_url = database_url.set(drivername="postgresql+psycopg")

engine = create_engine(
    database_url,
    connect_args={"check_same_thread": False} if database_url.get_backend_name() == "sqlite" else {},
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def ensure_reading_glucose_level_column():
    with engine.begin() as connection:
        columns = inspect(connection).get_columns("readings")
        if all(column["name"] != "glucose_level" for column in columns):
            ddl = "ALTER TABLE readings ADD COLUMN glucose_level VARCHAR"
            if connection.dialect.name == "postgresql":
                ddl = "ALTER TABLE readings ADD COLUMN IF NOT EXISTS glucose_level VARCHAR"
            connection.execute(text(ddl))


def ensure_account_security_columns():
    """Add the email-verification and temporary-password columns to existing databases.

    Accounts that existed before email verification are marked verified so nobody is
    locked out; existing patients are not forced to change their password.
    """
    boolean_true = "1"
    boolean_false = "0"
    with engine.begin() as connection:
        if connection.dialect.name == "postgresql":
            boolean_true, boolean_false = "TRUE", "FALSE"
        inspector = inspect(connection)
        wanted = {
            "medical_personnel": [
                ("email_verified", f"BOOLEAN NOT NULL DEFAULT {boolean_true}"),
                ("email_verified_at", "TIMESTAMP NULL"),
            ],
            "patients": [
                ("must_change_password", f"BOOLEAN NOT NULL DEFAULT {boolean_false}"),
                ("temp_password_expires_at", "TIMESTAMP NULL"),
            ],
        }
        for table, columns in wanted.items():
            existing = {column["name"] for column in inspector.get_columns(table)}
            for name, ddl in columns:
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


# Dependency — used in every route to get DB session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
