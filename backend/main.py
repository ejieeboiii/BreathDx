import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv

# Optional local configuration (copy .env.example to .env). Real environment variables win.
load_dotenv(Path(__file__).with_name(".env"))

from fastapi import FastAPI

from fastapi.middleware.cors import CORSMiddleware

from database import SessionLocal, engine, ensure_account_security_columns, ensure_reading_glucose_level_column

import models

from routes_auth import router as auth_router

from routes_patients import router as patients_router

from routes_readings import router as readings_router
from routes_activity import router as activity_router
from routes_notifications import router as notifications_router
from notifications import run_scheduler
from audit import ensure_activity_log_protection
from reading_sync import run_reading_sync, sync_target



models.Base.metadata.create_all(bind=engine)
ensure_reading_glucose_level_column()
ensure_account_security_columns()
ensure_activity_log_protection(engine)


@asynccontextmanager
async def lifespan(_app):
    tasks = []
    # Time-based notifications (scan reminders). Set BREATHDX_DISABLE_SCHEDULER=1 to turn off.
    if os.getenv("BREATHDX_DISABLE_SCHEDULER") != "1":
        tasks.append(asyncio.create_task(run_scheduler(SessionLocal)))
    sync = sync_target()
    if sync is not None:
        target, source_id = sync
        tasks.append(asyncio.create_task(run_reading_sync(target, source_id)))
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        if sync is not None:
            sync[0].dispose()



app = FastAPI(

    title="BreathDx — Non-Invasive Diabetes Monitoring System",

    description="Breath analysis system for diabetes health monitoring",

    version="2.0.0",
    lifespan=lifespan,

)



app.add_middleware(

    CORSMiddleware,

    allow_origins=["*"],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],

)



app.include_router(auth_router,     prefix="/auth",     tags=["Authentication"])

app.include_router(patients_router, prefix="/patients", tags=["Patients"])

app.include_router(readings_router, prefix="/readings", tags=["Readings & Sensor"])
app.include_router(activity_router, prefix="/activity-logs", tags=["Activity Logs"])
app.include_router(notifications_router, prefix="/notifications", tags=["Notifications"])



@app.get("/")

def root():

    return {

        "system": "BreathDx — Non-Invasive Diabetes Monitoring System",

        "version": "2.0.0",

        "status": "running",

        "roles": ["Medical Personnel", "Patient"],

        "docs": "/docs"

    }



@app.get("/health")

def health():

    return {"status": "ok"}
