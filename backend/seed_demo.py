"""Create the designated BreathDx test accounts and sample readings for evaluation.

Usage (from the backend folder, with the virtual environment active):

    python seed_demo.py
    python seed_demo.py --provider-email you@example.com --patient-email patient@example.com

Passwords come from BREATHDX_SEED_PROVIDER_PASSWORD and BREATHDX_SEED_PATIENT_PASSWORD.
If they are not set, strong random passwords are generated and printed once.

The script is safe to run more than once:
- Existing accounts are left alone. Their passwords change only with --reset-passwords.
- Sample readings are added only when the test patient has none.
- It never sends email and never deletes anything.

It writes to the database named by BREATHDX_DATABASE_URL (default: ./diabetes_monitoring.db).
"""

import argparse
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv

# Use the same optional .env as the server, so both point at the same database.
load_dotenv(Path(__file__).with_name(".env"))

import models  # noqa: E402  (imported after the environment is loaded)
from account_security import generate_temporary_password, validate_new_password
from audit import record_activity
from auth import hash_password
from classifier import classify_diabetes_level, classify_glucose_level, get_health_suggestion
from database import (
    SessionLocal,
    engine,
    ensure_account_security_columns,
    ensure_reading_glucose_level_column,
)
from audit import ensure_activity_log_protection
from glucose_inference import estimate_glucose

DEFAULT_PROVIDER_EMAIL = "breathdx.admin.demo@example.com"
DEFAULT_PATIENT_EMAIL = "breathdx.patient.demo@example.com"

# (days ago, acetone ppm, temperature °C, humidity %) — a spread across the three levels.
SAMPLE_READINGS = [
    (27, 1.10, 29.5, 62.0),
    (23, 1.35, 30.1, 60.5),
    (19, 1.62, 28.8, 64.0),
    (15, 2.05, 29.9, 61.2),
    (11, 2.70, 30.4, 59.8),
    (8, 3.10, 29.2, 63.1),
    (5, 3.85, 30.0, 60.0),
    (3, 2.40, 29.6, 61.7),
    (1, 1.45, 29.1, 62.4),
]


def _password(env_name: str, label: str):
    value = os.getenv(env_name)
    if value:
        try:
            validate_new_password(value)
        except Exception as exc:  # HTTPException from the shared validator
            sys.exit(f"{env_name} is not a valid password: {getattr(exc, 'detail', exc)}")
        return value, False
    return generate_temporary_password(14), True


def _prepare_schema():
    models.Base.metadata.create_all(bind=engine)
    ensure_reading_glucose_level_column()
    ensure_account_security_columns()
    ensure_activity_log_protection(engine)


def seed(provider_email: str, patient_email: str, reset_passwords: bool) -> int:
    _prepare_schema()
    provider_password, provider_generated = _password("BREATHDX_SEED_PROVIDER_PASSWORD", "provider")
    patient_password, patient_generated = _password("BREATHDX_SEED_PATIENT_PASSWORD", "patient")
    report = []

    db = SessionLocal()
    try:
        provider = db.query(models.MedicalPersonnel).filter(
            models.MedicalPersonnel.email == provider_email).first()
        if provider is None:
            provider = models.MedicalPersonnel(
                full_name="Dr. Demo Evaluator",
                email=provider_email,
                hashed_password=hash_password(provider_password),
                profession="Medical Staff (Administrator)",
                email_verified=True,
                email_verified_at=datetime.now(timezone.utc),
            )
            db.add(provider)
            db.commit()
            db.refresh(provider)
            report.append(("Medical staff (administrator)", provider_email, provider_password, provider_generated))
        elif reset_passwords:
            provider.hashed_password = hash_password(provider_password)
            provider.email_verified = True
            db.commit()
            report.append(("Medical staff (administrator)", provider_email, provider_password, provider_generated))
        else:
            print(f"Medical staff account {provider_email} already exists; password unchanged.")

        if db.query(models.Patient).filter(models.Patient.email == patient_email).first() is None \
                and db.query(models.MedicalPersonnel).filter(models.MedicalPersonnel.email == patient_email).first():
            sys.exit("The patient email is already used by a medical staff account. Choose another.")

        patient = db.query(models.Patient).filter(models.Patient.email == patient_email).first()
        if patient is None:
            patient = models.Patient(
                full_name="Juan Demo Patient",
                email=patient_email,
                hashed_password=hash_password(patient_password),
                age=45,
                gender="Male",
                contact="09000000000",
                is_diabetic="Unknown",
                medical_personnel_id=provider.id,
                must_change_password=False,
            )
            db.add(patient)
            db.commit()
            db.refresh(patient)
            report.append(("Patient (regular user)", patient_email, patient_password, patient_generated))
        elif reset_passwords:
            patient.hashed_password = hash_password(patient_password)
            patient.must_change_password = False
            patient.temp_password_expires_at = None
            db.commit()
            report.append(("Patient (regular user)", patient_email, patient_password, patient_generated))
        else:
            print(f"Patient account {patient_email} already exists; password unchanged.")

        added = 0
        if patient.medical_personnel_id != provider.id:
            print("The test patient belongs to a different medical staff account; sample readings skipped.")
        elif db.query(models.Reading).filter(models.Reading.patient_id == patient.id).count() == 0:
            now = datetime.now(timezone.utc)
            for days_ago, ppm, temperature, humidity in SAMPLE_READINGS:
                level = classify_diabetes_level(ppm)
                predicted = estimate_glucose(ppm)
                db.add(models.Reading(
                    patient_id=patient.id,
                    acetone_ppm=ppm,
                    temperature=temperature,
                    humidity=humidity,
                    diabetes_level=level,
                    raw_sensor_value=None,
                    suggestion=get_health_suggestion(level),
                    predicted_bgl=predicted,
                    glucose_level=classify_glucose_level(predicted),
                    taken_at=now - timedelta(days=days_ago, hours=2),
                ))
                added += 1
            db.commit()
        else:
            print("The test patient already has readings; sample readings skipped.")

        if report or added:
            record_activity(
                db,
                action="Seed Test Data",
                module="System",
                description=f"Designated test accounts prepared; {added} sample readings added.",
                actor_role="system",
                actor_name="Seed script",
                medical_personnel_id=provider.id,
                patient_id=patient.id,
            )
    finally:
        db.close()

    print(f"Sample readings added: {added}")
    if report:
        print("\nTest accounts (record these now; passwords are not stored in readable form):")
        for role, email, password, generated in report:
            note = " (generated)" if generated else ""
            print(f"  {role:32} {email:40} {password}{note}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Create BreathDx test accounts and sample data.")
    parser.add_argument("--provider-email", default=DEFAULT_PROVIDER_EMAIL)
    parser.add_argument("--patient-email", default=DEFAULT_PATIENT_EMAIL)
    parser.add_argument("--reset-passwords", action="store_true",
                        help="Set new passwords on test accounts that already exist.")
    args = parser.parse_args()
    if args.provider_email.lower() == args.patient_email.lower():
        sys.exit("Use different email addresses for the two test accounts.")
    return seed(args.provider_email.strip().lower(), args.patient_email.strip().lower(), args.reset_passwords)


if __name__ == "__main__":
    raise SystemExit(main())
