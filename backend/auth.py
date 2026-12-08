import os

from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from database import get_db
import models

SECRET_KEY = os.getenv("BREATHDX_SECRET_KEY") or "breathdx-secret-key-change-in-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

# ─── Password ─────────────────────────────────────────────────────────────────
def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

# ─── Token ────────────────────────────────────────────────────────────────────
def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    to_encode.update({"exp": datetime.utcnow() + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_medical_from_token(token: str, db: Session) -> models.MedicalPersonnel:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("role") != "medical":
            raise HTTPException(status_code=403, detail="Access denied. Medical personnel only.")
        user_id = payload.get("user_id")
        user = db.query(models.MedicalPersonnel).filter(models.MedicalPersonnel.id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="Invalid token.")
        return user
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")

PASSWORD_CHANGE_REQUIRED = "Password change required. Set a new password to continue."


def require_password_changed(user):
    """Accounts on a temporary password may only change it, view their profile, or sign out."""
    if getattr(user, "must_change_password", False):
        raise HTTPException(status_code=403, detail=PASSWORD_CHANGE_REQUIRED)
    return user


def get_user_from_token(token: str, db: Session, allow_password_change_pending: bool = False):
    """Return the MedicalPersonnel or Patient a token belongs to, whatever the role."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    model = {"medical": models.MedicalPersonnel, "patient": models.Patient}.get(payload.get("role"))
    user = model and db.query(model).filter(model.id == payload.get("user_id")).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid token.")
    return user if allow_password_change_pending else require_password_changed(user)


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    return get_user_from_token(token, db)


def get_current_user_allow_pending(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    """For the few routes a user with a temporary password may still use."""
    return get_user_from_token(token, db, allow_password_change_pending=True)

# ─── Get Current Medical Personnel ───────────────────────────────────────────
def get_current_medical(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
) -> models.MedicalPersonnel:
    return get_medical_from_token(token, db)

# ─── Get Current Patient ──────────────────────────────────────────────────────
def get_current_patient(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
) -> models.Patient:
    return require_password_changed(get_current_patient_allow_pending(token, db))


def get_current_patient_allow_pending(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
) -> models.Patient:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("role") != "patient":
            raise HTTPException(status_code=403, detail="Access denied. Patients only.")
        user_id = payload.get("user_id")
        user = db.query(models.Patient).filter(models.Patient.id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="Invalid token.")
        return user
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
