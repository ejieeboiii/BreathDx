"""Email verification, temporary passwords and password-reset tokens."""
import hashlib
import os
import re
import secrets
import string
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

import models

VERIFY_EMAIL = "verify_email"
RESET_PASSWORD = "reset_password"

VERIFY_EMAIL_HOURS = int(os.getenv("BREATHDX_VERIFY_EMAIL_HOURS", "24"))
RESET_PASSWORD_MINUTES = int(os.getenv("BREATHDX_RESET_PASSWORD_MINUTES", "30"))
TEMP_PASSWORD_HOURS = int(os.getenv("BREATHDX_TEMP_PASSWORD_HOURS", "72"))
# Minimum gap between emails of the same kind to one account (limits abuse).
RESEND_COOLDOWN_SECONDS = int(os.getenv("BREATHDX_EMAIL_COOLDOWN_SECONDS", "60"))

MIN_PASSWORD_LENGTH = 8


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.utcoffset() is None else value.astimezone(timezone.utc)


# ─── Passwords ───────────────────────────────────────────────────────────────
def validate_new_password(password: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(status_code=400, detail=f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one letter and one number.")


def generate_temporary_password(length: int = 12) -> str:
    """Cryptographically random, without look-alike characters (0/O, 1/l/I)."""
    letters = "".join(c for c in string.ascii_letters if c not in "OIl")
    digits = "23456789"
    alphabet = letters + digits
    while True:
        password = "".join(secrets.choice(alphabet) for _ in range(length))
        if any(c in digits for c in password) and any(c.islower() for c in password) and any(c.isupper() for c in password):
            return password


def temporary_password_expiry() -> datetime:
    return now_utc() + timedelta(hours=TEMP_PASSWORD_HOURS)


def temporary_password_expired(patient: models.Patient) -> bool:
    expires = as_utc(patient.temp_password_expires_at)
    return bool(patient.must_change_password and expires and now_utc() > expires)


# ─── One-time email tokens ───────────────────────────────────────────────────
def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def role_of(user) -> str:
    return "patient" if isinstance(user, models.Patient) else "medical"


def _tokens(db: Session, role: str, user_id: int, purpose: str):
    return db.query(models.EmailToken).filter(
        models.EmailToken.user_role == role,
        models.EmailToken.user_id == user_id,
        models.EmailToken.purpose == purpose,
    )


def recently_sent(db: Session, user, purpose: str) -> bool:
    latest = _tokens(db, role_of(user), user.id, purpose).order_by(models.EmailToken.created_at.desc()).first()
    return bool(latest and now_utc() - as_utc(latest.created_at) < timedelta(seconds=RESEND_COOLDOWN_SECONDS))


def invalidate_tokens(db: Session, user, purpose: str) -> None:
    """Mark every unused token of this kind as used (e.g. after a new one is issued)."""
    for token in _tokens(db, role_of(user), user.id, purpose).filter(models.EmailToken.used_at.is_(None)):
        token.used_at = now_utc()


def issue_token(db: Session, user, purpose: str) -> str:
    """Create a single-use token, invalidating older ones. Returns the raw token (only ever emailed)."""
    lifetime = timedelta(hours=VERIFY_EMAIL_HOURS) if purpose == VERIFY_EMAIL else timedelta(minutes=RESET_PASSWORD_MINUTES)
    invalidate_tokens(db, user, purpose)
    raw = secrets.token_urlsafe(32)
    db.add(models.EmailToken(
        user_role=role_of(user), user_id=user.id, purpose=purpose,
        token_hash=_hash(raw), expires_at=now_utc() + lifetime,
    ))
    db.commit()
    return raw


def consume_token(db: Session, raw: str, purpose: str):
    """Validate and use up a token. Returns (token_row, user). Raises 400 with a clear reason."""
    token = db.query(models.EmailToken).filter(
        models.EmailToken.token_hash == _hash(raw or ""),
        models.EmailToken.purpose == purpose,
    ).first()
    kind = "verification" if purpose == VERIFY_EMAIL else "reset"
    if not token:
        raise HTTPException(status_code=400, detail=f"This {kind} link is invalid. Request a new one.")
    if token.used_at is not None:
        raise HTTPException(status_code=400, detail=f"This {kind} link has already been used. Request a new one if needed.")
    if now_utc() > as_utc(token.expires_at):
        raise HTTPException(status_code=400, detail=f"This {kind} link has expired. Request a new one.")
    model = models.Patient if token.user_role == "patient" else models.MedicalPersonnel
    user = db.get(model, token.user_id)
    if not user:
        raise HTTPException(status_code=400, detail=f"This {kind} link is invalid. Request a new one.")
    token.used_at = now_utc()
    return token, user
