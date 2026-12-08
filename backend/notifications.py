"""In-app notifications: storage, real-time delivery over WebSocket, and scheduled reminders.

Notifications are raised from activity log entries (see notify_from_activity), so every
notification corresponds to a recorded activity. Delivery never blocks or breaks the
action that caused it: if a recipient is offline the notification waits in the database.
"""
import asyncio
import logging
import os
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional, Set, Tuple

from fastapi import WebSocket
from sqlalchemy import func
from sqlalchemy.orm import Session

import audit
import models
import schemas

logger = logging.getLogger(__name__)

MEDICAL = "medical"
PATIENT = "patient"
Recipient = Tuple[str, int]

SCAN_REMINDER_DAYS = int(os.getenv("BREATHDX_SCAN_REMINDER_DAYS", "7"))
SCHEDULER_INTERVAL_SECONDS = int(os.getenv("BREATHDX_SCHEDULER_INTERVAL_SECONDS", "3600"))


def as_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.utcoffset() is None else value.astimezone(timezone.utc)


def recipient_of(user) -> Recipient:
    return (PATIENT, user.id) if isinstance(user, models.Patient) else (MEDICAL, user.id)


# ─── Real-time delivery ──────────────────────────────────────────────────────
class NotificationHub:
    """Tracks each signed-in user's open sockets and pushes events to them."""

    def __init__(self):
        self.connections: Dict[Recipient, Set[WebSocket]] = {}
        self.loop: Optional[asyncio.AbstractEventLoop] = None

    def register(self, recipient: Recipient, websocket: WebSocket):
        self.loop = asyncio.get_running_loop()
        self.connections.setdefault(recipient, set()).add(websocket)

    def unregister(self, recipient: Recipient, websocket: WebSocket):
        sockets = self.connections.get(recipient)
        if sockets is not None:
            sockets.discard(websocket)
            if not sockets:
                self.connections.pop(recipient, None)

    async def _send(self, recipient: Recipient, payload: dict):
        for websocket in list(self.connections.get(recipient, ())):
            try:
                await websocket.send_json(payload)
            except Exception:
                self.unregister(recipient, websocket)

    def push(self, recipient: Recipient, payload: dict):
        """Send from any context: the event loop itself or a worker thread."""
        loop = self.loop
        if loop is None or loop.is_closed() or recipient not in self.connections:
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        try:
            if running is loop:
                loop.create_task(self._send(recipient, payload))
            else:
                asyncio.run_coroutine_threadsafe(self._send(recipient, payload), loop)
        except RuntimeError:
            logger.warning("Notification push skipped: event loop unavailable.")


hub = NotificationHub()


def unread_count(db: Session, recipient: Recipient) -> int:
    role, user_id = recipient
    return db.query(func.count(models.Notification.id)).filter(
        models.Notification.recipient_role == role,
        models.Notification.recipient_id == user_id,
        models.Notification.is_read.is_(False),
    ).scalar() or 0


def serialize(notification: models.Notification) -> dict:
    return schemas.NotificationResponse.model_validate(notification).model_dump(mode="json")


def create_notification(
    db: Session,
    recipient: Recipient,
    *,
    category: str,
    title: str,
    message: str,
    severity: str = "info",
    link: Optional[str] = None,
    activity_log_id: Optional[int] = None,
) -> Optional[models.Notification]:
    """Store a notification and push it live. Never raises."""
    role, user_id = recipient
    if user_id is None:
        return None
    notification = models.Notification(
        recipient_role=role, recipient_id=user_id, category=category, severity=severity,
        title=title, message=message, link=link, activity_log_id=activity_log_id,
    )
    try:
        db.add(notification)
        db.commit()
        db.refresh(notification)
        hub.push(recipient, {
            "type": "notification",
            "notification": serialize(notification),
            "unread_count": unread_count(db, recipient),
        })
    except Exception:
        db.rollback()
        logger.exception("Could not create notification (%s).", category)
        return None
    return notification


def push_read_state(db: Session, recipient: Recipient, ids, is_read: bool):
    """Keep the user's other open tabs and devices in step after read/unread changes."""
    hub.push(recipient, {
        "type": "read_state", "ids": list(ids), "is_read": is_read,
        "unread_count": unread_count(db, recipient),
    })


# ─── Activity log → notifications ────────────────────────────────────────────
def notify_from_activity(db: Session, entry: models.ActivityLog, context: dict):
    """Decide who should hear about a recorded activity, and tell them."""
    key = (entry.module, entry.action, entry.status)
    provider = (MEDICAL, entry.medical_personnel_id)
    patient = (PATIENT, entry.patient_id)

    def send(recipient, **fields):
        if recipient[1] is not None:
            create_notification(db, recipient, activity_log_id=entry.id, **fields)

    if key == ("Readings", "Record Reading", "Success"):
        name = context.get("patient_name", "your patient")
        glucose = context.get("predicted_bgl")
        level = context.get("glucose_level") or "unclassified"
        reading_text = (f"estimated glucose {glucose:.0f} mg/dL ({level})" if glucose is not None
                        else f"{context.get('acetone_ppm', 0):.2f} ppm acetone")
        send(patient, category="reading", severity="success", link="/patient/results",
             title="Your breath scan is complete",
             message=f"New result saved: {reading_text}. Open My Results for details.")
        if context.get("needs_review"):
            send(provider, category="reading_review", severity="warning", link="/medical/readings",
                 title=f"Reading needs review: {name}",
                 message=f"{name}'s latest scan shows {reading_text}. Please review it.")
        else:
            send(provider, category="reading", severity="info", link="/medical/readings",
                 title=f"New reading for {name}", message=f"{name}'s scan was saved: {reading_text}.")

    elif key == ("Readings", "Record Reading", "Failed"):
        send(patient, category="scan_failed", severity="warning",
             title="Your breath sample was not accepted", message=f"{entry.description} Please try again.")

    elif key == ("Readings", "Delete", "Success"):
        send(patient, category="reading_deleted", severity="info", link="/patient/results",
             title="A reading was removed", message="Your healthcare provider removed one of your recorded readings.")

    elif key == ("Patients", "Create", "Success"):
        send(patient, category="account", severity="success",
             title="Welcome to BreathDx",
             message=f"Your healthcare provider {entry.actor_name} created your account. "
                     "Start a breath scan from the Scan button whenever you are ready.")

    elif key == ("Patients", "Reset Password", "Success"):
        send(patient, category="security", severity="warning",
             title="Your password was reset",
             message=f"{entry.actor_name} reset your password. Use the new credentials they gave you.")

    elif key == ("Authentication", "Login", "Failed"):
        recipient = patient if entry.actor_role == PATIENT else provider
        send(recipient, category="security", severity="warning",
             title="Failed sign-in attempt",
             message="Someone tried to sign in to your account with a wrong password. "
                     "If this was not you, change your password.")

    elif key in {("Authentication", "Change Password", "Success"), ("Authentication", "Reset Password", "Success")}:
        owner = patient if entry.actor_role == PATIENT else provider
        send(owner, category="security", severity="info",
             title="Your password was changed",
             message="Your BreathDx password was updated. If this was not you, use Forgot password right away.")
        if entry.actor_role == PATIENT and context.get("first_login"):
            send(provider, category="patient_activated", severity="success", link="/medical/patients",
                 title=f"{entry.actor_name} activated their account",
                 message=f"{entry.actor_name} signed in and replaced their temporary password.")

    elif key == ("Authentication", "Verify Email", "Success") and entry.actor_role == MEDICAL:
        send(provider, category="account", severity="success",
             title="Welcome to BreathDx",
             message="Your email is verified. Add your patients from the Patients page to start monitoring.")

    elif key == ("Breath Scan", "Start Scan", "Success") and entry.actor_role == PATIENT:
        send(provider, category="scan", severity="info", link="/medical/dashboard",
             title=f"{entry.actor_name} started a breath scan",
             message=f"{entry.actor_name} reserved the sensor for a self-service scan.")

    elif key == ("Scheduler", "Scan Reminder", "Success"):
        days = context.get("days_since", SCAN_REMINDER_DAYS)
        name = context.get("patient_name", "A patient")
        send(patient, category="scan_reminder", severity="info",
             title="Time for your breath scan",
             message=f"It has been {days} days since your last breath scan. "
                     "Regular scans help your provider follow your trend.")
        send(provider, category="scan_overdue", severity="warning", link="/medical/patients",
             title=f"{name} is overdue for a scan",
             message=f"{name} has not completed a breath scan in {days} days.")


audit.add_listener(notify_from_activity)


# ─── Scheduled background task (time-based notifications) ────────────────────
def run_scan_reminders(db: Session, now: Optional[datetime] = None) -> int:
    """Remind patients with no scan in SCAN_REMINDER_DAYS days, at most once per period."""
    now = as_utc(now) or datetime.now(timezone.utc)
    window = timedelta(days=SCAN_REMINDER_DAYS)
    last_reading = dict(db.query(models.Reading.patient_id, func.max(models.Reading.taken_at))
                        .group_by(models.Reading.patient_id).all())
    reminded = 0
    for patient in db.query(models.Patient).all():
        last_activity = as_utc(last_reading.get(patient.id)) or as_utc(patient.created_at)
        if last_activity is None or now - last_activity < window:
            continue
        recent = db.query(models.Notification.created_at).filter(
            models.Notification.recipient_role == PATIENT,
            models.Notification.recipient_id == patient.id,
            models.Notification.category == "scan_reminder",
        ).order_by(models.Notification.created_at.desc()).first()
        if recent and now - as_utc(recent[0]) < window:
            continue
        days = (now - last_activity).days
        audit.record_activity(
            db, action="Scan Reminder", module="Scheduler", actor_role="system",
            actor_name="BreathDx scheduler", medical_personnel_id=patient.medical_personnel_id,
            patient_id=patient.id,
            description=f"Sent a scan reminder to {patient.full_name} ({days} days since the last scan).",
            context={"days_since": days, "patient_name": patient.full_name},
        )
        reminded += 1
    return reminded


async def run_scheduler(session_factory, interval_seconds: int = SCHEDULER_INTERVAL_SECONDS):
    await asyncio.sleep(30)  # let the app finish starting
    while True:
        try:
            def job():
                with session_factory() as db:
                    return run_scan_reminders(db)
            sent = await asyncio.to_thread(job)
            if sent:
                logger.info("Scheduler sent %d scan reminder(s).", sent)
        except Exception:
            logger.exception("Scan reminder job failed; it will retry.")
        await asyncio.sleep(interval_seconds)
