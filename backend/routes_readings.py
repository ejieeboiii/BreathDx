from fastapi import APIRouter, Depends, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from typing import Dict, List, Optional, Tuple
from database import SessionLocal, get_db
from auth import get_current_medical, get_current_patient, get_medical_from_token
from glucose_inference import GlucoseModelError, estimate_glucose
from classifier import (
    raw_to_ppm,
    classify_diabetes_level,
    classify_glucose_level,
    get_level_color,
    get_health_suggestion,
    validate_breath_signal,
    effective_adc,
)
from patient_readings import router as patient_readings_router
from patient_scan import router as patient_scan_router
import listener_session
from audit import record_activity
import models, schemas
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter()

# Same rule as the web app's "Readings needing review" filter.
READINGS_NEEDING_REVIEW = {"Low", "Danger - Low", "High", "Danger - High", "Review required"}
router.include_router(patient_readings_router)
router.include_router(patient_scan_router)


def build_reading_result(
    reading,
    patient_name: str,
    acetone_ppm: float,
    level: str,
    color: str,
    suggestion: str,
) -> dict:
    return {
        "reading": reading,
        "patient_name": patient_name,
        "acetone_ppm": acetone_ppm,
        "diabetes_level": level,
        "level_color": color,
        "suggestion": suggestion,
        "predicted_bgl": reading.predicted_bgl,
        "glucose_level": reading.effective_glucose_level,
    }


class MedicalSocketManager:
    def __init__(self):
        self.connections: Dict[int, List[Tuple[WebSocket, Optional[int]]]] = {}

    def register(self, medical_id: int, websocket: WebSocket, patient_id: Optional[int]):
        """Register an already-accepted WebSocket connection."""
        self.connections.setdefault(medical_id, []).append((websocket, patient_id))

    def disconnect(self, medical_id: int, websocket: WebSocket):
        current = self.connections.get(medical_id, [])
        self.connections[medical_id] = [(ws, pid) for ws, pid in current if ws != websocket]
        if not self.connections[medical_id]:
            del self.connections[medical_id]

    async def broadcast_reading(self, medical_id: int, payload: dict):
        targets = list(self.connections.get(medical_id, []))
        stale: List[WebSocket] = []
        for websocket, subscribed_patient_id in targets:
            if subscribed_patient_id is not None and subscribed_patient_id != payload["patient_id"]:
                continue
            try:
                await websocket.send_json(payload)
            except Exception:
                stale.append(websocket)
        for websocket in stale:
            self.disconnect(medical_id, websocket)


socket_manager = MedicalSocketManager()


def _resolve_listener_session() -> dict:
    armed = listener_session.get_armed_session()
    if armed:
        return armed

    raise HTTPException(
        status_code=400,
        detail="No active scan. Start a scan in the patient mobile app before using the device.",
    )


@router.get("/listener/ping")
def listener_ping():
    """No auth — web uses this to detect an outdated backend."""
    return {"ok": True, "feature": "listener"}


@router.post("/listener/start", response_model=schemas.ArmedPatientResponse)
def start_listener(
    body: schemas.ListenerArmRequest,
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
    request: Request = None,
):
    patient = db.query(models.Patient).filter(
        models.Patient.id == body.patient_id,
        models.Patient.medical_personnel_id == current.id,
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    if not listener_session.arm_listener(current.id, patient.id, patient.full_name):
        raise HTTPException(status_code=409, detail="The device already has an active scan. Finish or stop it before selecting another patient.")
    record_activity(db, actor=current, action="Start Scan", module="Breath Scan", patient_id=patient.id,
                    request=request, description=f"Reserved the breath sensor for {patient.full_name} (#{patient.id}).")
    return {
        "armed": True,
        "patient_id": patient.id,
        "patient_name": patient.full_name,
        "message": f"Listener armed for {patient.full_name}. ESP32 will use this patient automatically.",
    }


@router.post("/listener/stop", response_model=schemas.ArmedPatientResponse)
def stop_listener(current=Depends(get_current_medical), db: Session = Depends(get_db), request: Request = None):
    if not listener_session.disarm_listener(current.id):
        raise HTTPException(status_code=409, detail="The scan is processing or belongs to another provider.")
    record_activity(db, actor=current, action="Stop Scan", module="Breath Scan", request=request,
                    description="Cancelled the breath sensor reservation.")
    return {"armed": False, "message": "Listener stopped."}


@router.get("/listener/armed-patient", response_model=schemas.ArmedPatientResponse)
def get_armed_patient():
    armed = listener_session.get_armed_session()
    if not armed:
        return {
            "armed": False,
            "message": "No scan active. Start a scan in the patient mobile app.",
        }
    return {
        "armed": True,
        "patient_id": armed["patient_id"],
        "patient_name": armed["patient_name"],
    }


# ─── RECEIVE FROM ESP32 ───────────────────────────────────────────────────────
@router.post("/sensor", response_model=schemas.ReadingResult)
async def receive_sensor_data(data: schemas.SensorData, db: Session = Depends(get_db)):
    # Validate sensor data ranges
    if not (-20 <= data.temperature <= 60):
        logger.warning(f"Invalid sensor data rejected: temperature={data.temperature} (must be between -20 and 60)")
        raise HTTPException(status_code=400, detail="Invalid sensor data: temperature must be between -20 and 60")
    if not (0 <= data.humidity <= 100):
        logger.warning(f"Invalid sensor data rejected: humidity={data.humidity} (must be between 0 and 100)")
        raise HTTPException(status_code=400, detail="Invalid sensor data: humidity must be between 0 and 100")
    if not (0 <= data.raw_sensor_value <= 4095):
        logger.warning(f"Invalid sensor data rejected: raw_sensor_value={data.raw_sensor_value} (must be between 0 and 4095)")
        raise HTTPException(status_code=400, detail="Invalid sensor data: raw_sensor_value must be between 0 and 4095")

    session = _resolve_listener_session()
    ok, breath_msg = validate_breath_signal(data.raw_sensor_value, data.baseline_adc)
    if not ok:
        record_activity(db, action="Record Reading", module="Readings", status="Failed",
                        actor_role="device", actor_name="BreathDx sensor",
                        medical_personnel_id=session["medical_personnel_id"],
                        patient_id=session["patient_id"],
                        description=f"Breath sample for {session['patient_name']} rejected: {breath_msg}")
        raise HTTPException(status_code=400, detail=breath_msg)

    claimed_session = listener_session.claim_reading(session["session_id"])
    if not claimed_session:
        raise HTTPException(
            status_code=409,
            detail="This listener session is already processing a reading or has stopped.",
        )

    try:
        patient_id = claimed_session["patient_id"]
        patient = db.query(models.Patient).filter(models.Patient.id == patient_id).first()
        if not patient:
            raise HTTPException(status_code=404, detail="Patient not found.")

        acetone_ppm = raw_to_ppm(
            data.raw_sensor_value,
            data.temperature,
            data.humidity,
            data.baseline_adc,
        )
        level = classify_diabetes_level(acetone_ppm)
        color = get_level_color(level)
        suggestion = get_health_suggestion(level)
        try:
            predicted_bgl = estimate_glucose(acetone_ppm)
        except GlucoseModelError as exc:
            logger.exception("Could not estimate glucose with the configured SVR model.")
            raise HTTPException(
                status_code=503,
                detail="The SVR glucose model is unavailable or failed to make a prediction.",
            ) from exc

        reading = models.Reading(
            patient_id=patient_id,
            acetone_ppm=acetone_ppm,
            temperature=data.temperature,
            humidity=data.humidity,
            diabetes_level=level,
            raw_sensor_value=data.raw_sensor_value,
            suggestion=suggestion,
            predicted_bgl=predicted_bgl,
            glucose_level=classify_glucose_level(predicted_bgl),
        )
        db.add(reading)
        db.commit()
        listener_session.complete_reading(claimed_session["session_id"])
        db.refresh(reading)
    except Exception:
        listener_session.release_reading(claimed_session["session_id"])
        raise

    payload = {
        "type": "reading_created",
        "patient_id": reading.patient_id,
        "patient_name": patient.full_name,
        "reading": {
            "id": reading.id,
            "acetone_ppm": reading.acetone_ppm,
            "temperature": reading.temperature,
            "humidity": reading.humidity,
            "diabetes_level": reading.diabetes_level.value if hasattr(reading.diabetes_level, "value") else reading.diabetes_level,
            "raw_sensor_value": reading.raw_sensor_value,
            "suggestion": reading.suggestion,
            "taken_at": schemas.as_utc_datetime(reading.taken_at).isoformat(),
            "predicted_bgl": reading.predicted_bgl,
            "glucose_level": reading.effective_glucose_level,
        },
        "acetone_ppm": acetone_ppm,
        "diabetes_level": level,
        "level_color": color,
        "suggestion": suggestion,
        "predicted_bgl": predicted_bgl,
        "glucose_level": reading.effective_glucose_level,
    }
    record_activity(db, action="Record Reading", module="Readings",
                    actor_role="device", actor_name="BreathDx sensor",
                    medical_personnel_id=patient.medical_personnel_id, patient_id=patient.id,
                    description=(f"Breath reading #{reading.id} saved for {patient.full_name}: "
                                 f"{acetone_ppm:.2f} ppm acetone, estimated glucose {predicted_bgl:.0f} mg/dL "
                                 f"({reading.effective_glucose_level or 'unclassified'})."),
                    context={
                        "patient_name": patient.full_name,
                        "acetone_ppm": acetone_ppm,
                        "predicted_bgl": predicted_bgl,
                        "glucose_level": reading.effective_glucose_level,
                        "needs_review": reading.effective_glucose_level in READINGS_NEEDING_REVIEW,
                    })
    await socket_manager.broadcast_reading(patient.medical_personnel_id, payload)
    return build_reading_result(
        reading, patient.full_name, acetone_ppm, level, color, suggestion
    )


@router.websocket("/ws/medical")
async def medical_readings_ws(
    websocket: WebSocket,
    token: str = Query(...),
    patient_id: Optional[int] = Query(default=None),
):
    # Accept first; do not use Depends(get_db) on WebSocket routes (breaks the handshake).
    await websocket.accept()
    db = SessionLocal()
    medical_user = None
    try:
        try:
            medical_user = get_medical_from_token(token, db)
        except HTTPException as exc:
            reason = exc.detail if isinstance(exc.detail, str) else "Authentication failed."
            await websocket.close(code=1008, reason=reason)
            return

        if patient_id is not None:
            patient = db.query(models.Patient).filter(
                models.Patient.id == patient_id,
                models.Patient.medical_personnel_id == medical_user.id,
            ).first()
            if not patient:
                await websocket.close(code=1008, reason="Patient access denied.")
                return

        socket_manager.register(medical_user.id, websocket, patient_id)
        await websocket.send_json({
            "type": "connected",
            "message": "WebSocket connected.",
            "patient_id": patient_id,
        })

        while True:
            message = await websocket.receive_text()
            if message == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        if medical_user is not None:
            socket_manager.disconnect(medical_user.id, websocket)
    finally:
        db.close()

# ─── GET ALL READINGS (Medical) ───────────────────────────────────────────────
@router.get("/all", response_model=List[schemas.ReadingResponse])
def get_all_readings(db: Session = Depends(get_db), current=Depends(get_current_medical)):
    patient_ids = [p.id for p in db.query(models.Patient).filter(
        models.Patient.medical_personnel_id == current.id).all()]
    readings = db.query(models.Reading).filter(
        models.Reading.patient_id.in_(patient_ids)
    ).order_by(models.Reading.taken_at.desc()).all()
    return readings 

# ─── GET PATIENT READINGS (Medical) ──────────────────────────────────────────
@router.get("/patient/{patient_id}", response_model=List[schemas.ReadingResponse])
def get_patient_readings(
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

    readings = db.query(models.Reading).filter(
        models.Reading.patient_id == patient_id
    ).order_by(models.Reading.taken_at.desc()).all()

    return readings

# ─── GET PATIENT LATEST READING (Medical) ─────────────────────────────────────
@router.get("/patient/{patient_id}/latest", response_model=schemas.ReadingResponse)
def get_patient_latest_reading(
    patient_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
):
    patient = db.query(models.Patient).filter(
        models.Patient.id == patient_id,
        models.Patient.medical_personnel_id == current.id,
    ).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    reading = db.query(models.Reading).filter(
        models.Reading.patient_id == patient_id
    ).order_by(models.Reading.taken_at.desc()).first()
    if not reading:
        raise HTTPException(status_code=404, detail="No readings found.")
    return reading


# ─── DELETE READING (Medical) ─────────────────────────────────────────────────
@router.delete("/{reading_id}")
def delete_reading(
    reading_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
    request: Request = None,
):
    reading = db.query(models.Reading).filter(models.Reading.id == reading_id).first()
    if not reading:
        raise HTTPException(status_code=404, detail="Reading not found.")
    owner = db.query(models.Patient).filter(
        models.Patient.id == reading.patient_id,
        models.Patient.medical_personnel_id == current.id,
    ).first()
    if not owner:
        raise HTTPException(status_code=404, detail="Reading not found.")
    taken_at = reading.taken_at
    db.delete(reading)
    db.commit()
    record_activity(db, actor=current, action="Delete", module="Readings", patient_id=owner.id, request=request,
                    description=f"Deleted reading #{reading_id} ({taken_at:%Y-%m-%d %H:%M} UTC) for {owner.full_name}.")
    return {"message": "Reading deleted successfully."}
