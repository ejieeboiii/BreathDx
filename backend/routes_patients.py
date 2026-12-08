from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from typing import List
from database import get_db
from auth import get_current_medical, get_current_patient, hash_password
from audit import record_activity
from email_service import send_email
import account_security as security
import email_templates
import models, schemas

router = APIRouter()

def _email_temporary_password(patient, password: str, provider, reset: bool) -> bool:
    provider_name = getattr(provider, "full_name", None) or "Your healthcare provider"
    return send_email(patient.email, *email_templates.temporary_credentials_email(
        patient.full_name, patient.email, password, provider_name, security.TEMP_PASSWORD_HOURS, reset=reset))


# ─── ADD PATIENT (Medical only) ───────────────────────────────────────────────
@router.post("/", response_model=schemas.PatientCreatedResponse)
def add_patient(
    data: schemas.PatientCreate,
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
    request: Request = None,
):
    full_name = ' '.join(data.full_name.split())
    if not full_name:
        raise HTTPException(status_code=400, detail="Enter the patient's full name.")
    email = str(data.email).strip()
    duplicate_email = db.query(models.Patient.id).filter(
        func.lower(func.trim(models.Patient.email)) == email.lower()
    ).first()
    existing_names = db.query(models.Patient.full_name).filter(
        models.Patient.medical_personnel_id == current.id
    ).all()
    duplicate_name = any(' '.join(name.split()).casefold() == full_name.casefold() for (name,) in existing_names)
    conflicts = []
    if duplicate_name:
        conflicts.append('A patient with this full name is already registered in your patient list.')
    if duplicate_email:
        conflicts.append('This email is already registered. Use a different email address.')
    if conflicts:
        raise HTTPException(status_code=409, detail=' '.join(conflicts))
    # Always a server-generated temporary password; the patient must replace it at first sign-in.
    temporary_password = security.generate_temporary_password()
    patient = models.Patient(
        full_name=full_name,
        email=email,
        hashed_password=hash_password(temporary_password),
        must_change_password=True,
        temp_password_expires_at=security.temporary_password_expiry(),
        age=data.age,
        gender=data.gender,
        contact=data.contact,
        is_diabetic=data.is_diabetic,
        medical_personnel_id=current.id
    )
    db.add(patient)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.query(models.Patient.id).filter(func.lower(models.Patient.email) == email.lower()).first():
            raise HTTPException(status_code=409, detail='This email is already registered. Use a different email address.')
        raise HTTPException(status_code=409, detail='Unable to save this patient. Refresh your patient list and try again.')
    db.refresh(patient)
    email_sent = _email_temporary_password(patient, temporary_password, current, reset=False)
    record_activity(db, actor=current, action="Create", module="Patients", patient_id=patient.id, request=request,
                    description=f"Registered patient {patient.full_name} (#{patient.id}, {patient.email}); temporary "
                                f"password {'emailed' if email_sent else 'NOT emailed (delivery failed)'}.")
    # Returned once to the provider as a fallback in case the email does not arrive.
    patient.temporary_password = temporary_password
    patient.email_sent = email_sent
    return patient

# ─── GET ALL PATIENTS (Medical only) ─────────────────────────────────────────
@router.get("/", response_model=List[schemas.PatientResponse])
def get_patients(db: Session = Depends(get_db), current=Depends(get_current_medical)):
    return db.query(models.Patient).filter(
        models.Patient.medical_personnel_id == current.id
    ).all()

# ─── GET SINGLE PATIENT ───────────────────────────────────────────────────────
@router.get("/{patient_id}", response_model=schemas.PatientResponse)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_medical)
):
    patient = db.query(models.Patient).filter(
        models.Patient.id == patient_id,
        models.Patient.medical_personnel_id == current.id
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    return patient

# ─── RESET PATIENT PASSWORD (Medical only) ─────────────────────────────────────
@router.post("/{patient_id}/reset-password", response_model=schemas.PatientCredentialsOnce)
def reset_patient_password(
    patient_id: int,
    data: schemas.PatientResetPassword = schemas.PatientResetPassword(),
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
    request: Request = None,
):
    patient = db.query(models.Patient).filter(
        models.Patient.id == patient_id,
        models.Patient.medical_personnel_id == current.id,
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    raw = (data.new_password or "").strip()
    new_password = raw if raw else security.generate_temporary_password()
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    # Any password set by a provider is temporary: the patient must replace it at next sign-in.
    patient.hashed_password = hash_password(new_password)
    patient.must_change_password = True
    patient.temp_password_expires_at = security.temporary_password_expiry()
    security.invalidate_tokens(db, patient, security.RESET_PASSWORD)
    db.commit()
    email_sent = _email_temporary_password(patient, new_password, current, reset=True)
    record_activity(db, actor=current, action="Reset Password", module="Patients", patient_id=patient.id, request=request,
                    description=f"Reset the password for patient {patient.full_name} (#{patient.id}); temporary password "
                                f"{'emailed' if email_sent else 'NOT emailed (delivery failed)'}.")

    return schemas.PatientCredentialsOnce(
        email=patient.email,
        temporary_password=new_password,
        email_sent=email_sent,
        message=("The temporary password was emailed to the patient. They must change it at next sign-in."
                 if email_sent else
                 "The email could not be sent. Share these credentials securely with the patient; "
                 "they must change the password at next sign-in."),
    )


# ─── DELETE PATIENT ───────────────────────────────────────────────────────────
@router.delete("/{patient_id}")
def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
    request: Request = None,
):
    patient = db.query(models.Patient).filter(
        models.Patient.id == patient_id,
        models.Patient.medical_personnel_id == current.id
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    full_name = patient.full_name
    db.delete(patient)
    db.commit()
    record_activity(db, actor=current, action="Delete", module="Patients", patient_id=patient_id,
                    request=request, description=f"Deleted patient {full_name} (#{patient_id}).")
    return {"message": f"Patient '{full_name}' deleted successfully."}

# ─── GET OWN PROFILE (Patient only) ──────────────────────────────────────────
@router.get("/me/profile", response_model=schemas.PatientResponse)
def get_my_profile(current=Depends(get_current_patient)):
    return current
