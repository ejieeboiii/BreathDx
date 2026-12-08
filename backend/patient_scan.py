"""Self-service scans on the same LAN API used by the single ESP32 prototype."""
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from auth import get_current_patient
from audit import record_activity
from database import get_db
import listener_session

router = APIRouter()


@router.post('/my/scan/start')
def start_my_scan(current=Depends(get_current_patient), db: Session = Depends(get_db), request: Request = None):
    if not listener_session.arm_listener(
        current.medical_personnel_id, current.id, current.full_name, patient_initiated=True
    ):
        raise HTTPException(status_code=409, detail='The device is reserved for another scan. Wait for it to finish or cancel your current scan.')
    record_activity(db, actor=current, action='Start Scan', module='Breath Scan', request=request,
                    description='Started a self-service breath scan.')
    return {'armed': True, 'message': 'Ready for your breath scan. The reservation expires in five minutes.'}


@router.get('/my/scan')
def my_scan_status(current=Depends(get_current_patient)):
    session = listener_session.get_armed_session()
    # Do not expose another patient's name, ID, or session.
    owned = bool(session and session['patient_id'] == current.id and session.get('patient_initiated'))
    return {'armed': owned, 'processing': bool(owned and session['processing'])}


@router.post('/my/scan/stop')
def stop_my_scan(current=Depends(get_current_patient), db: Session = Depends(get_db), request: Request = None):
    if not listener_session.disarm_listener(current.medical_personnel_id, patient_id=current.id):
        raise HTTPException(status_code=409, detail='The scan is processing or this reservation belongs to another session.')
    record_activity(db, actor=current, action='Stop Scan', module='Breath Scan', request=request,
                    description='Cancelled a self-service breath scan.')
    return {'armed': False, 'message': 'Your scan reservation has ended.'}
