"""Patient endpoints for the public mobile site. Run separately from the LAN app."""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import schemas
from routes_auth import get_me_patient, patient_login
from patient_readings import router as patient_readings_router

if len(os.getenv("BREATHDX_SECRET_KEY", "")) < 32:
    raise RuntimeError("Set BREATHDX_SECRET_KEY to a random secret before starting the patient API.")

app = FastAPI(title="BreathDx Patient API", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://breathdx-mobile.vercel.app"],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)
app.add_api_route("/auth/patient/login", patient_login, methods=["POST"], response_model=schemas.PatientTokenResponse)
app.add_api_route("/auth/patient/me", get_me_patient, methods=["GET"], response_model=schemas.PatientResponse)
app.include_router(patient_readings_router, prefix="/readings")
