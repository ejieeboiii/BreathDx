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


# Dependency — used in every route to get DB session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
