"""Read-only audit trail API. There are deliberately no write, update or delete routes."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import get_current_medical
from database import get_db
import models
import schemas

router = APIRouter()


def _day_start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=timezone.utc)


@router.get("/", response_model=schemas.ActivityLogPage)
def list_activity_logs(
    q: Optional[str] = Query(default=None, max_length=200),
    role: Optional[str] = None,
    module: Optional[str] = None,
    action: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current=Depends(get_current_medical),
):
    """Activity of the signed-in provider and of their patients and devices."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=400, detail="The start date must be on or before the end date.")
    query = db.query(models.ActivityLog).filter(
        models.ActivityLog.medical_personnel_id == current.id
    )
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(or_(
            models.ActivityLog.actor_name.ilike(term),
            models.ActivityLog.description.ilike(term),
            models.ActivityLog.action.ilike(term),
        ))
    for column, value in (
        (models.ActivityLog.actor_role, role),
        (models.ActivityLog.module, module),
        (models.ActivityLog.action, action),
        (models.ActivityLog.status, status),
    ):
        if value:
            query = query.filter(column == value)
    if date_from:
        query = query.filter(models.ActivityLog.created_at >= _day_start(date_from))
    if date_to:
        query = query.filter(models.ActivityLog.created_at < _day_start(date_to + timedelta(days=1)))

    total = query.count()
    items = query.order_by(models.ActivityLog.created_at.desc(), models.ActivityLog.id.desc()) \
        .offset(offset).limit(limit).all()
    return {"total": total, "items": items}


@router.get("/filters", response_model=schemas.ActivityLogFilters)
def activity_log_filters(db: Session = Depends(get_db), current=Depends(get_current_medical)):
    """Distinct values that exist in this provider's log, for the filter menus."""
    scoped = db.query(models.ActivityLog).filter(models.ActivityLog.medical_personnel_id == current.id)

    def distinct(column):
        return sorted(value for (value,) in scoped.with_entities(column).distinct() if value)

    return {
        "roles": distinct(models.ActivityLog.actor_role),
        "modules": distinct(models.ActivityLog.module),
        "actions": distinct(models.ActivityLog.action),
        "statuses": distinct(models.ActivityLog.status),
    }
