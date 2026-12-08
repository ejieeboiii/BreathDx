from pydantic import BaseModel, EmailStr, field_validator, AliasChoices, Field
from datetime import datetime, timezone
from typing import Optional, List
from models import DiabetesLevel


def as_utc_datetime(value: datetime) -> datetime:
    if value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


# ─── MEDICAL PERSONNEL ───────────────────────────────────────────────────────
class MedicalRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    profession: Optional[str] = "Doctor"

class MedicalLogin(BaseModel):
    email: EmailStr
    password: str

class MedicalResponse(BaseModel):
    id: int
    full_name: str
    email: str
    profession: Optional[str]
    created_at: datetime
    class Config:
        from_attributes = True

class MedicalTokenResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    user: MedicalResponse


# ─── PATIENT AUTH ─────────────────────────────────────────────────────────────
class PatientLogin(BaseModel):
    email: EmailStr
    password: str

class PatientTokenResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    user: 'PatientResponse'


# ─── PATIENT ─────────────────────────────────────────────────────────────────
class PatientCreate(BaseModel):
    full_name: str
    email: EmailStr
    # Ignored: the server always generates a secure temporary password and emails it.
    password: Optional[str] = None
    age: int
    gender: str
    contact: Optional[str] = None
    is_diabetic: Optional[str] = "Unknown"

class PatientResponse(BaseModel):
    id: int
    full_name: str
    email: str
    age: int
    gender: str
    contact: Optional[str]
    is_diabetic: Optional[str]
    medical_personnel_id: int
    created_at: datetime
    must_change_password: bool = False
    class Config:
        from_attributes = True

class PatientCreatedResponse(PatientResponse):
    # Shown to the provider once, as a fallback if the email cannot be delivered.
    temporary_password: str
    email_sent: bool

class PatientResetPassword(BaseModel):
    new_password: Optional[str] = None

class PatientCredentialsOnce(BaseModel):
    email: str
    temporary_password: str
    message: str
    email_sent: bool = False


# ─── ACCOUNT EMAIL FLOWS ──────────────────────────────────────────────────────
class RegistrationResponse(BaseModel):
    message: str
    email: str
    email_sent: bool

class EmailRequest(BaseModel):
    email: EmailStr
    role: str = "medical"  # medical | patient

class TokenRequest(BaseModel):
    token: str

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

class MessageResponse(BaseModel):
    message: str


# ─── READING ─────────────────────────────────────────────────────────────────
class SensorData(BaseModel):
    patient_id: Optional[int] = None
    raw_sensor_value: int
    baseline_adc: Optional[int] = None
    temperature: float
    humidity: float


class ListenerArmRequest(BaseModel):
    patient_id: int


class ArmedPatientResponse(BaseModel):
    armed: bool
    patient_id: Optional[int] = None
    patient_name: Optional[str] = None
    message: Optional[str] = None

class ReadingResponse(BaseModel):
    id: int
    patient_id: int
    acetone_ppm: float
    temperature: float
    humidity: float
    diabetes_level: DiabetesLevel
    raw_sensor_value: Optional[int]
    suggestion: Optional[str]
    taken_at: datetime
    predicted_bgl: Optional[float] = None  # SVR-estimated blood glucose level

    glucose_level: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("effective_glucose_level", "glucose_level"),
    )

    @field_validator("taken_at")
    @classmethod
    def normalize_taken_at_to_utc(cls, value: datetime) -> datetime:
        return as_utc_datetime(value)

    class Config:
        from_attributes = True

class ReadingResult(BaseModel):
    reading: ReadingResponse
    patient_name: str
    acetone_ppm: float
    diabetes_level: str
    level_color: str
    suggestion: str
    predicted_bgl: Optional[float] = None  # SVR-estimated blood glucose level

    glucose_level: Optional[str] = None

class ActivityLogResponse(BaseModel):
    id: int
    actor_id: Optional[int]
    actor_role: str
    actor_name: str
    action: str
    module: str
    description: str
    status: str
    patient_id: Optional[int]
    ip_address: Optional[str]
    created_at: datetime

    @field_validator("created_at")
    @classmethod
    def normalize_created_at_to_utc(cls, value: datetime) -> datetime:
        return as_utc_datetime(value)

    class Config:
        from_attributes = True


class ActivityLogPage(BaseModel):
    total: int
    items: List[ActivityLogResponse]


class ActivityLogFilters(BaseModel):
    roles: List[str]
    modules: List[str]
    actions: List[str]
    statuses: List[str]


class NotificationResponse(BaseModel):
    id: int
    category: str
    severity: str
    title: str
    message: str
    link: Optional[str]
    is_read: bool
    read_at: Optional[datetime]
    activity_log_id: Optional[int]
    created_at: datetime

    @field_validator("created_at", "read_at")
    @classmethod
    def normalize_to_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        return as_utc_datetime(value) if value is not None else None

    class Config:
        from_attributes = True


class NotificationPage(BaseModel):
    total: int
    unread_count: int
    items: List[NotificationResponse]


class UnreadCount(BaseModel):
    unread_count: int


class TrendData(BaseModel):
    date: str
    acetone_ppm: float
    diabetes_level: str