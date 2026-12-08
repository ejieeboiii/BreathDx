from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime, ForeignKey, Enum

from sqlalchemy.orm import relationship

from database import Base
from classifier import GLUCOSE_REVIEW_REQUIRED, classify_glucose_level

from datetime import datetime, timezone
from typing import Optional

import enum



class DiabetesLevel(str, enum.Enum):

    NORMAL = "Normal"

    PRE_DIABETIC = "Pre-Diabetic"

    DIABETIC = "Diabetic"



# ─── MEDICAL PERSONNEL ───────────────────────────────────────────────────────

class MedicalPersonnel(Base):

    __tablename__ = "medical_personnel"



    id = Column(Integer, primary_key=True, index=True)

    full_name = Column(String, nullable=False)

    email = Column(String, unique=True, index=True, nullable=False)

    hashed_password = Column(String, nullable=False)

    profession = Column(String, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    # Self-registered providers must confirm their email before signing in.
    email_verified = Column(Boolean, nullable=False, default=False)

    email_verified_at = Column(DateTime(timezone=True), nullable=True)



    patients = relationship("Patient", back_populates="medical_personnel")





# ─── PATIENT ─────────────────────────────────────────────────────────────────

class Patient(Base):

    __tablename__ = "patients"



    id = Column(Integer, primary_key=True, index=True)

    full_name = Column(String, nullable=False)

    email = Column(String, unique=True, index=True, nullable=False)

    hashed_password = Column(String, nullable=False)

    age = Column(Integer, nullable=False)

    gender = Column(String, nullable=False)

    contact = Column(String, nullable=True)

    is_diabetic = Column(String, nullable=True)

    medical_personnel_id = Column(Integer, ForeignKey("medical_personnel.id"), nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow)

    # Accounts created by a provider start with an emailed temporary password that must be changed.
    must_change_password = Column(Boolean, nullable=False, default=False)

    temp_password_expires_at = Column(DateTime(timezone=True), nullable=True)



    medical_personnel = relationship("MedicalPersonnel", back_populates="patients")

    readings = relationship("Reading", back_populates="patient")





# ─── READING ─────────────────────────────────────────────────────────────────

class Reading(Base):

    __tablename__ = "readings"



    id = Column(Integer, primary_key=True, index=True)

    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False)

    acetone_ppm = Column(Float, nullable=False)

    temperature = Column(Float, nullable=False)

    humidity = Column(Float, nullable=False)

    diabetes_level = Column(Enum(DiabetesLevel), nullable=False)

    raw_sensor_value = Column(Integer, nullable=True)

    suggestion = Column(String, nullable=True)
    predicted_bgl = Column(Float, nullable=True)  # SVR-estimated blood glucose level
    glucose_level = Column(String, nullable=True)
    taken_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    @property
    def effective_glucose_level(self) -> Optional[str]:
        # Apply the current chart to legacy readings without rewriting stored results.
        return classify_glucose_level(self.predicted_bgl)

    @property
    def glucose_review_required(self) -> bool:
        return self.effective_glucose_level == GLUCOSE_REVIEW_REQUIRED


    patient = relationship("Patient", back_populates="readings")


# ─── ACTIVITY LOG (append-only audit trail) ──────────────────────────────────
class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    # No foreign keys: entries must survive deletion of the users they describe.
    actor_id = Column(Integer, nullable=True)
    actor_role = Column(String, nullable=False)  # medical | patient | device | system
    actor_name = Column(String, nullable=False)
    action = Column(String, nullable=False, index=True)
    module = Column(String, nullable=False, index=True)
    description = Column(String, nullable=False)
    status = Column(String, nullable=False, default="Success")
    # Provider whose audit view includes this entry (their own and their patients' activity).
    medical_personnel_id = Column(Integer, nullable=True, index=True)
    patient_id = Column(Integer, nullable=True, index=True)
    ip_address = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)


# ─── EMAIL TOKEN (verification and password-reset links) ─────────────────────
class EmailToken(Base):
    __tablename__ = "email_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_role = Column(String, nullable=False)  # medical | patient
    user_id = Column(Integer, nullable=False, index=True)
    purpose = Column(String, nullable=False)  # verify_email | reset_password
    # Only a SHA-256 hash is stored; the raw token exists only in the emailed link.
    token_hash = Column(String, nullable=False, unique=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ─── NOTIFICATION ─────────────────────────────────────────────────────────────
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    recipient_role = Column(String, nullable=False, index=True)  # medical | patient
    recipient_id = Column(Integer, nullable=False, index=True)
    category = Column(String, nullable=False, index=True)
    severity = Column(String, nullable=False, default="info")  # info | success | warning
    title = Column(String, nullable=False)
    message = Column(String, nullable=False)
    link = Column(String, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False, index=True)
    read_at = Column(DateTime(timezone=True), nullable=True)
    activity_log_id = Column(Integer, nullable=True)  # the audit entry that triggered it
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)
