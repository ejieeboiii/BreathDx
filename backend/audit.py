"""Activity log / audit trail.

Every significant action calls record_activity(). Entries are append-only:
the API exposes no update or delete route, the ORM refuses changes, and
database triggers reject UPDATE and DELETE statements on the table.
"""
import logging
from typing import Optional

from sqlalchemy import event, text
from sqlalchemy.orm import Session

import models

logger = logging.getLogger(__name__)

SUCCESS = "Success"
FAILED = "Failed"

# Listeners called with each new entry (used to raise notifications).
_listeners = []


def add_listener(callback):
    """Register callback(db, entry, context), called after each entry is saved."""
    if callback not in _listeners:
        _listeners.append(callback)


def _client_ip(request) -> Optional[str]:
    if request is None:
        return None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def actor_fields(actor) -> dict:
    """Describe a MedicalPersonnel or Patient as the actor of an entry."""
    if isinstance(actor, models.Patient):
        return dict(actor_id=actor.id, actor_role="patient", actor_name=actor.full_name,
                    medical_personnel_id=actor.medical_personnel_id, patient_id=actor.id)
    return dict(actor_id=actor.id, actor_role="medical", actor_name=actor.full_name,
                medical_personnel_id=actor.id)


def record_activity(
    db: Session,
    *,
    action: str,
    module: str,
    description: str,
    actor=None,
    actor_role: Optional[str] = None,
    actor_name: Optional[str] = None,
    status: str = SUCCESS,
    medical_personnel_id: Optional[int] = None,
    patient_id: Optional[int] = None,
    request=None,
    context: Optional[dict] = None,
) -> Optional[models.ActivityLog]:
    """Write one audit entry in its own commit. Never breaks the calling action.

    `context` is passed to listeners (e.g. notifications) but is not stored.
    """
    try:
        fields = actor_fields(actor) if actor is not None else dict(
            actor_id=None, actor_role=actor_role or "system", actor_name=actor_name or "System",
            medical_personnel_id=None, patient_id=None,
        )
        if actor_role:
            fields["actor_role"] = actor_role
        if actor_name:
            fields["actor_name"] = actor_name
        if medical_personnel_id is not None:
            fields["medical_personnel_id"] = medical_personnel_id
        if patient_id is not None:
            fields["patient_id"] = patient_id
        entry = models.ActivityLog(
            **fields, action=action, module=module, description=description,
            status=status, ip_address=_client_ip(request),
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
    except Exception:
        db.rollback()
        logger.exception("Could not write activity log entry (%s / %s).", module, action)
        return None
    for callback in _listeners:
        try:
            callback(db, entry, context or {})
        except Exception:
            logger.exception("Activity log listener failed.")
    return entry


@event.listens_for(models.ActivityLog, "before_update")
def _refuse_update(_mapper, _connection, _target):
    raise PermissionError("Activity log entries cannot be modified.")


@event.listens_for(models.ActivityLog, "before_delete")
def _refuse_delete(_mapper, _connection, _target):
    raise PermissionError("Activity log entries cannot be deleted.")


def ensure_activity_log_protection(engine):
    """Install database triggers that reject UPDATE and DELETE on activity_logs."""
    with engine.begin() as connection:
        if connection.dialect.name == "sqlite":
            for operation in ("UPDATE", "DELETE"):
                connection.execute(text(
                    f"CREATE TRIGGER IF NOT EXISTS activity_logs_no_{operation.lower()} "
                    f"BEFORE {operation} ON activity_logs "
                    "BEGIN SELECT RAISE(ABORT, 'activity_logs is append-only'); END"
                ))
        elif connection.dialect.name == "postgresql":
            connection.execute(text(
                "CREATE OR REPLACE FUNCTION activity_logs_append_only() RETURNS trigger AS $$ "
                "BEGIN RAISE EXCEPTION 'activity_logs is append-only'; END; $$ LANGUAGE plpgsql"
            ))
            connection.execute(text("DROP TRIGGER IF EXISTS activity_logs_append_only ON activity_logs"))
            connection.execute(text(
                "CREATE TRIGGER activity_logs_append_only BEFORE UPDATE OR DELETE ON activity_logs "
                "FOR EACH ROW EXECUTE FUNCTION activity_logs_append_only()"
            ))
