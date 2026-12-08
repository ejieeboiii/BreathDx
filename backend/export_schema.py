"""Write the BreathDx database schema to ../database/ as plain SQL files.

    python export_schema.py

The application creates and upgrades its own tables on startup (see main.py and
database.py), so these files are reference copies for evaluators and DBAs.
They are generated from models.py: run this script again after changing a model.
"""

from pathlib import Path

from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.schema import CreateIndex, CreateTable

import models

OUTPUT_DIR = Path(__file__).resolve().parent.parent / "database"

SQLITE_TRIGGERS = """
-- Audit trail protection: activity_logs is append-only.
CREATE TRIGGER IF NOT EXISTS activity_logs_no_update BEFORE UPDATE ON activity_logs
BEGIN SELECT RAISE(ABORT, 'activity_logs is append-only'); END;

CREATE TRIGGER IF NOT EXISTS activity_logs_no_delete BEFORE DELETE ON activity_logs
BEGIN SELECT RAISE(ABORT, 'activity_logs is append-only'); END;
"""

POSTGRES_TRIGGERS = """
-- Audit trail protection: activity_logs is append-only.
CREATE OR REPLACE FUNCTION activity_logs_append_only() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'activity_logs is append-only'; END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS activity_logs_append_only ON activity_logs;
CREATE TRIGGER activity_logs_append_only BEFORE UPDATE OR DELETE ON activity_logs
FOR EACH ROW EXECUTE FUNCTION activity_logs_append_only();
"""

HEADER = """-- BreathDx – Non-Invasive Diabetes Monitoring System
-- Database schema ({dialect}). Generated from backend/models.py by backend/export_schema.py.
-- The backend creates these tables automatically on first start; this file is for reference
-- or for creating an empty database by hand.
--
-- Tables
--   medical_personnel  Medical staff (administrator role). Self-registered; email must be verified.
--   patients           Patients (regular users). Created by medical staff with an emailed
--                      temporary password that must be changed at first login.
--   readings           Breath-analysis results: acetone ppm, temperature, humidity, level,
--                      SVR-estimated blood glucose and the health suggestion.
--   activity_logs      Append-only audit trail (UPDATE/DELETE blocked by triggers below).
--   notifications      In-app notifications, pushed in real time over WebSocket.
--   email_tokens       SHA-256 hashes of single-use email verification / password reset tokens.

"""


def render(dialect, triggers: str, name: str) -> str:
    parts = [HEADER.format(dialect=name)]
    for table in models.Base.metadata.sorted_tables:
        parts.append(str(CreateTable(table).compile(dialect=dialect)).strip() + ";\n")
        for index in sorted(table.indexes, key=lambda item: item.name):
            parts.append(str(CreateIndex(index).compile(dialect=dialect)).strip() + ";\n")
        parts.append("")
    parts.append(triggers.strip() + "\n")
    return "\n".join(parts)


def main() -> None:
    OUTPUT_DIR.mkdir(exist_ok=True)
    outputs = {
        "schema.sqlite.sql": render(sqlite.dialect(), SQLITE_TRIGGERS, "SQLite"),
        "schema.postgresql.sql": render(postgresql.dialect(), POSTGRES_TRIGGERS, "PostgreSQL"),
    }
    for filename, sql in outputs.items():
        (OUTPUT_DIR / filename).write_text(sql, encoding="utf-8", newline="\n")
        print(f"Wrote {OUTPUT_DIR / filename}")


if __name__ == "__main__":
    main()
