from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session
from database import get_db
from auth import (
    hash_password, verify_password, create_access_token,
    get_current_medical, get_current_patient_allow_pending, get_current_user_allow_pending,
)
from audit import record_activity, FAILED
from email_service import send_email
import account_security as security
import email_templates
import models, schemas

router = APIRouter()

GENERIC_EMAIL_MESSAGE = ("If an account matches that email address, we have sent a message to it. "
                         "Check your inbox and spam folder.")


def _send_verification(db: Session, user: models.MedicalPersonnel) -> bool:
    token = security.issue_token(db, user, security.VERIFY_EMAIL)
    link = f"{email_templates.web_app_url()}/verify-email?token={token}"
    return send_email(user.email, *email_templates.verification_email(user.full_name, link, security.VERIFY_EMAIL_HOURS))


def _find_by_email(db: Session, model, email: str):
    return db.query(model).filter(func.lower(func.trim(model.email)) == email.strip().lower()).first()


def _set_new_password(user, new_password: str):
    user.hashed_password = hash_password(new_password)
    if isinstance(user, models.Patient):
        # The temporary password is replaced and stops working immediately.
        user.must_change_password = False
        user.temp_password_expires_at = None


# ─── MEDICAL REGISTER ─────────────────────────────────────────────────────────
@router.post("/medical/register", response_model=schemas.RegistrationResponse)
def medical_register(data: schemas.MedicalRegister, db: Session = Depends(get_db), request: Request = None):
    if _find_by_email(db, models.MedicalPersonnel, str(data.email)):
        record_activity(db, action="Register", module="Authentication", status=FAILED,
                        actor_role="medical", actor_name=str(data.email), request=request,
                        description=f"Registration rejected: {data.email} is already registered.")
        raise HTTPException(status_code=400, detail="Email already registered. If you have not verified it yet, "
                                                    "use \"Resend verification email\" on the sign-in page.")
    if not data.full_name.strip():
        raise HTTPException(status_code=400, detail="Enter your full name.")
    security.validate_new_password(data.password)
    user = models.MedicalPersonnel(
        full_name=' '.join(data.full_name.split()),
        email=str(data.email).strip(),
        hashed_password=hash_password(data.password),
        profession=data.profession,
        email_verified=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    email_sent = _send_verification(db, user)
    record_activity(db, actor=user, action="Register", module="Authentication", request=request,
                    status="Success" if email_sent else FAILED,
                    description=f"Healthcare provider account created for {user.email}; verification email "
                                f"{'sent' if email_sent else 'could not be sent'}.")
    return {
        "message": ("Account created. We sent a verification link to your email. Verify your email to sign in."
                    if email_sent else
                    "Account created, but the verification email could not be sent. Use \"Resend verification email\" to try again."),
        "email": user.email,
        "email_sent": email_sent,
    }


# ─── EMAIL VERIFICATION ───────────────────────────────────────────────────────
@router.post("/verify-email", response_model=schemas.MessageResponse)
def verify_email(data: schemas.TokenRequest, db: Session = Depends(get_db), request: Request = None):
    _token, user = security.consume_token(db, data.token, security.VERIFY_EMAIL)
    user.email_verified = True
    user.email_verified_at = security.now_utc()
    db.commit()
    record_activity(db, actor=user, action="Verify Email", module="Authentication", request=request,
                    description=f"Verified email address {user.email}.")
    return {"message": "Your email is verified. You can now sign in."}


@router.post("/resend-verification", response_model=schemas.MessageResponse)
def resend_verification(data: schemas.EmailRequest, db: Session = Depends(get_db), request: Request = None):
    user = _find_by_email(db, models.MedicalPersonnel, str(data.email))
    if user and not user.email_verified and not security.recently_sent(db, user, security.VERIFY_EMAIL):
        sent = _send_verification(db, user)
        record_activity(db, actor=user, action="Resend Verification", module="Authentication", request=request,
                        status="Success" if sent else FAILED,
                        description=f"Verification email {'resent' if sent else 'could not be sent'} to {user.email}.")
    # Same answer whether or not the account exists, so emails cannot be probed.
    return {"message": GENERIC_EMAIL_MESSAGE}


# ─── MEDICAL LOGIN ────────────────────────────────────────────────────────────
@router.post("/medical/login", response_model=schemas.MedicalTokenResponse)
def medical_login(data: schemas.MedicalLogin, db: Session = Depends(get_db), request: Request = None):
    user = db.query(models.MedicalPersonnel).filter(models.MedicalPersonnel.email == data.email).first()
    if not user or not verify_password(data.password, user.hashed_password):
        record_activity(db, action="Login", module="Authentication", status=FAILED,
                        actor_role="medical", actor_name=user.full_name if user else str(data.email),
                        medical_personnel_id=user.id if user else None, request=request,
                        description=f"Failed provider sign-in attempt for {data.email}.")
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.email_verified:
        record_activity(db, actor=user, action="Login", module="Authentication", status=FAILED, request=request,
                        description="Sign-in blocked: email address not verified yet.")
        raise HTTPException(status_code=403, detail="Please verify your email address before signing in. "
                                                    "Check your inbox, or request a new verification email.")
    record_activity(db, actor=user, action="Login", module="Authentication", request=request,
                    description="Signed in to the provider web app.")
    token = create_access_token({"user_id": user.id, "role": "medical"})
    return {"access_token": token, "token_type": "bearer", "role": "medical", "user": user}


# ─── PATIENT LOGIN ────────────────────────────────────────────────────────────
@router.post("/patient/login", response_model=schemas.PatientTokenResponse)
def patient_login(data: schemas.PatientLogin, db: Session = Depends(get_db), request: Request = None):
    user = db.query(models.Patient).filter(models.Patient.email == data.email).first()
    if not user or not verify_password(data.password, user.hashed_password):
        if user:
            record_activity(db, actor=user, action="Login", module="Authentication", status=FAILED,
                            request=request, description="Failed patient sign-in attempt (wrong password).")
        else:
            record_activity(db, action="Login", module="Authentication", status=FAILED,
                            actor_role="patient", actor_name=str(data.email), request=request,
                            description=f"Failed patient sign-in attempt for unknown email {data.email}.")
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if security.temporary_password_expired(user):
        record_activity(db, actor=user, action="Login", module="Authentication", status=FAILED, request=request,
                        description="Sign-in blocked: temporary password expired.")
        raise HTTPException(status_code=403, detail="Your temporary password has expired. Use \"Forgot password\" "
                                                    "to set a new one, or ask your healthcare provider to send a new one.")
    record_activity(db, actor=user, action="Login", module="Authentication", request=request,
                    description="Signed in to the patient app" +
                                (" with a temporary password (password change required)." if user.must_change_password else "."))
    token = create_access_token({"user_id": user.id, "role": "patient"})
    return {"access_token": token, "token_type": "bearer", "role": "patient", "user": user}


# ─── CHANGE PASSWORD (signed in; also completes the first-login change) ──────
@router.post("/change-password", response_model=schemas.MessageResponse)
def change_password(data: schemas.ChangePasswordRequest, db: Session = Depends(get_db),
                    current=Depends(get_current_user_allow_pending), request: Request = None):
    if not verify_password(data.current_password, current.hashed_password):
        record_activity(db, actor=current, action="Change Password", module="Authentication", status=FAILED,
                        request=request, description="Password change rejected: current password was incorrect.")
        raise HTTPException(status_code=400, detail="Your current password is incorrect.")
    security.validate_new_password(data.new_password)
    if data.new_password == data.current_password:
        raise HTTPException(status_code=400, detail="Choose a new password that is different from the current one.")
    first_login = bool(getattr(current, "must_change_password", False))
    _set_new_password(current, data.new_password)
    security.invalidate_tokens(db, current, security.RESET_PASSWORD)
    db.commit()
    record_activity(db, actor=current, action="Change Password", module="Authentication", request=request,
                    description="Replaced the temporary password at first sign-in." if first_login else "Changed password.",
                    context={"first_login": first_login})
    send_email(current.email, *email_templates.password_changed_email(current.full_name))
    return {"message": "Your password has been changed."}


# ─── FORGOT / RESET PASSWORD ──────────────────────────────────────────────────
@router.post("/forgot-password", response_model=schemas.MessageResponse)
def forgot_password(data: schemas.EmailRequest, db: Session = Depends(get_db), request: Request = None):
    if data.role not in {"medical", "patient"}:
        raise HTTPException(status_code=400, detail="Unknown account type.")
    model = models.Patient if data.role == "patient" else models.MedicalPersonnel
    user = _find_by_email(db, model, str(data.email))
    if user and not security.recently_sent(db, user, security.RESET_PASSWORD):
        token = security.issue_token(db, user, security.RESET_PASSWORD)
        link = f"{email_templates.web_app_url()}/reset-password?token={token}"
        sent = send_email(user.email, *email_templates.password_reset_email(
            user.full_name, link, security.RESET_PASSWORD_MINUTES))
        record_activity(db, actor=user, action="Forgot Password", module="Authentication", request=request,
                        status="Success" if sent else FAILED,
                        description=f"Password reset link {'emailed' if sent else 'could not be emailed'} to {user.email}.")
    # Same answer whether or not the account exists, so emails cannot be probed.
    return {"message": GENERIC_EMAIL_MESSAGE}


@router.post("/reset-password")
def reset_password(data: schemas.ResetPasswordRequest, db: Session = Depends(get_db), request: Request = None):
    # Check the new password first, so a weak choice does not use up the link.
    security.validate_new_password(data.new_password)
    _token, user = security.consume_token(db, data.token, security.RESET_PASSWORD)
    _set_new_password(user, data.new_password)
    if isinstance(user, models.MedicalPersonnel) and not user.email_verified:
        # Using an emailed link proves the provider owns the address.
        user.email_verified = True
        user.email_verified_at = security.now_utc()
    security.invalidate_tokens(db, user, security.RESET_PASSWORD)
    db.commit()
    record_activity(db, actor=user, action="Reset Password", module="Authentication", request=request,
                    description="Reset password using an emailed link.")
    send_email(user.email, *email_templates.password_changed_email(user.full_name))
    role = security.role_of(user)
    return {
        "message": "Your password has been reset. " + (
            "Sign in to the BreathDx patient app with your new password." if role == "patient"
            else "You can now sign in with your new password."),
        "role": role,
    }


# ─── LOGOUT (either role) ─────────────────────────────────────────────────────
@router.post("/logout")
def logout(db: Session = Depends(get_db), current=Depends(get_current_user_allow_pending), request: Request = None):
    # Tokens are stateless; the client discards its token. This records the sign-out.
    record_activity(db, actor=current, action="Logout", module="Authentication", request=request,
                    description="Signed out.")
    return {"message": "Signed out."}

# ─── GET ME (Medical) ─────────────────────────────────────────────────────────
@router.get("/medical/me", response_model=schemas.MedicalResponse)
def get_me_medical(current=Depends(get_current_medical)):
    return current

# ─── GET ME (Patient) ─────────────────────────────────────────────────────────
@router.get("/patient/me", response_model=schemas.PatientResponse)
def get_me_patient(current=Depends(get_current_patient_allow_pending)):
    # Allowed while a password change is pending so the app knows to show that screen.
    return current
