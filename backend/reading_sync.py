"""Copy local scans to the hosted patient database."""

import asyncio
import logging
import os
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy import Column, Integer, MetaData, String, Table, create_engine, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from database import engine
from models import Patient, Reading
from schemas import as_utc_datetime

logger = logging.getLogger(__name__)
ledger = Table(
    "breathdx_reading_sync", MetaData(),
    Column("source", String, primary_key=True),
    Column("local_reading_id", Integer, primary_key=True),
)
reading_fields = [
    "acetone_ppm", "temperature", "humidity", "diabetes_level",
    "raw_sensor_value", "suggestion", "predicted_bgl",
]


def sync_readings(target, source_id):
    with Session(engine) as local, Session(target) as cloud, cloud.begin():
        cloud.execute(text("SELECT pg_advisory_xact_lock(77918532)"))
        ledger.create(cloud.connection(), checkfirst=True)
        synced_ids = set(cloud.scalars(
            select(ledger.c.local_reading_id).where(ledger.c.source == source_id)
        ))
        patient_ids = dict(cloud.execute(select(Patient.email, Patient.id)).all())
        pending = local.execute(
            select(Reading, Patient.email).join(Patient).order_by(Reading.id)
        )
        readings = []
        entries = []
        unmatched = 0
        for reading, email in pending:
            if reading.id in synced_ids:
                continue
            patient_id = patient_ids.get(email)
            if patient_id is None:
                unmatched += 1
                continue
            values = {field: getattr(reading, field) for field in reading_fields}
            # The hosted patient API uses the original reading schema.
            readings.append(dict(
                **values, patient_id=patient_id, taken_at=as_utc_datetime(reading.taken_at)
            ))
            entries.append(dict(source=source_id, local_reading_id=reading.id))
        if readings:
            cloud.execute(Reading.__table__.insert(), readings)
            cloud.execute(ledger.insert(), entries)
    return len(readings), unmatched


def sync_target():
    private_config = Path(os.getenv("LOCALAPPDATA", Path.home())) / "BreathDx" / "reading-sync.env"
    config = dotenv_values(private_config) if private_config.is_file() else {}
    url = os.getenv("BREATHDX_SYNC_DATABASE_URL") or config.get("BREATHDX_SYNC_DATABASE_URL")
    source_id = os.getenv("BREATHDX_SYNC_SOURCE_ID") or config.get("BREATHDX_SYNC_SOURCE_ID")
    if not url or not source_id or engine.dialect.name != "sqlite":
        return None
    target = make_url(url).set(drivername="postgresql+psycopg")
    return create_engine(target, pool_pre_ping=True, connect_args={"connect_timeout": 8}), source_id


async def run_reading_sync(target, source_id):
    last_unmatched = 0
    while True:
        try:
            copied, unmatched = await asyncio.to_thread(sync_readings, target, source_id)
            if copied or unmatched != last_unmatched:
                logger.info("Mobile scan sync copied %d; %d awaiting matching accounts.", copied, unmatched)
            last_unmatched = unmatched
        except Exception as exc:
            logger.warning("Mobile scan sync will retry (%s).", type(exc).__name__)
        await asyncio.sleep(15)
