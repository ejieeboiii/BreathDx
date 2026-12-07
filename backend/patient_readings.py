from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import get_current_patient
from database import get_db
import models
import schemas

router = APIRouter()


@router.get("/my", response_model=list[schemas.ReadingResponse])
def get_my_readings(db: Session = Depends(get_db), current=Depends(get_current_patient)):
    return db.query(models.Reading).filter(
        models.Reading.patient_id == current.id
    ).order_by(models.Reading.taken_at.desc()).all()


@router.get("/my/latest", response_model=schemas.ReadingResponse)
def get_my_latest(db: Session = Depends(get_db), current=Depends(get_current_patient)):
    reading = db.query(models.Reading).filter(
        models.Reading.patient_id == current.id
    ).order_by(models.Reading.taken_at.desc()).first()
    if not reading:
        raise HTTPException(status_code=404, detail="No readings found.")
    return reading
