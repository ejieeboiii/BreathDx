"""Notification inbox for both roles, plus the WebSocket that delivers them live."""
import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from auth import get_current_user, get_user_from_token
from database import SessionLocal, get_db
import models
import notifications
import schemas

router = APIRouter()


def _inbox(db: Session, recipient):
    role, user_id = recipient
    return db.query(models.Notification).filter(
        models.Notification.recipient_role == role,
        models.Notification.recipient_id == user_id,
    )


@router.get("/", response_model=schemas.NotificationPage)
def list_notifications(
    unread_only: bool = False,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current=Depends(get_current_user),
):
    recipient = notifications.recipient_of(current)
    query = _inbox(db, recipient)
    if unread_only:
        query = query.filter(models.Notification.is_read.is_(False))
    total = query.count()
    items = query.order_by(models.Notification.created_at.desc(), models.Notification.id.desc()) \
        .offset(offset).limit(limit).all()
    return {"total": total, "unread_count": notifications.unread_count(db, recipient), "items": items}


@router.get("/unread-count", response_model=schemas.UnreadCount)
def get_unread_count(db: Session = Depends(get_db), current=Depends(get_current_user)):
    return {"unread_count": notifications.unread_count(db, notifications.recipient_of(current))}


def _set_read(db: Session, current, notification_id: int, is_read: bool):
    recipient = notifications.recipient_of(current)
    # Scoped to the signed-in user: another user's notification reads as "not found".
    notification = _inbox(db, recipient).filter(models.Notification.id == notification_id).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notification.is_read = is_read
    notification.read_at = datetime.now(timezone.utc) if is_read else None
    db.commit()
    db.refresh(notification)
    notifications.push_read_state(db, recipient, [notification.id], is_read)
    return notification


@router.post("/read-all", response_model=schemas.UnreadCount)
def mark_all_read(db: Session = Depends(get_db), current=Depends(get_current_user)):
    recipient = notifications.recipient_of(current)
    unread = _inbox(db, recipient).filter(models.Notification.is_read.is_(False)).all()
    now = datetime.now(timezone.utc)
    for notification in unread:
        notification.is_read = True
        notification.read_at = now
    db.commit()
    notifications.push_read_state(db, recipient, [n.id for n in unread], True)
    return {"unread_count": 0}


@router.post("/{notification_id}/read", response_model=schemas.NotificationResponse)
def mark_read(notification_id: int, db: Session = Depends(get_db), current=Depends(get_current_user)):
    return _set_read(db, current, notification_id, True)


@router.post("/{notification_id}/unread", response_model=schemas.NotificationResponse)
def mark_unread(notification_id: int, db: Session = Depends(get_db), current=Depends(get_current_user)):
    return _set_read(db, current, notification_id, False)


AUTH_TIMEOUT_SECONDS = 10


@router.websocket("/ws")
async def notifications_ws(websocket: WebSocket):
    """Clients send {"type": "auth", "token": "..."} as the first message.

    The token is not put in the URL, so it never appears in server or proxy access logs.
    """
    # Accept first, then authenticate; do not use Depends(get_db) on WebSocket routes.
    await websocket.accept()
    recipient = None
    try:
        try:
            first = await asyncio.wait_for(websocket.receive_json(), AUTH_TIMEOUT_SECONDS)
            token = first.get("token") if isinstance(first, dict) and first.get("type") == "auth" else None
        except (asyncio.TimeoutError, ValueError):
            token = None
        if not isinstance(token, str) or not token:
            await websocket.close(code=1008, reason="Authentication required.")
            return
        with SessionLocal() as db:
            try:
                user = get_user_from_token(token, db)
            except HTTPException as exc:
                await websocket.close(code=1008, reason=str(exc.detail))
                return
            recipient = notifications.recipient_of(user)
            count = notifications.unread_count(db, recipient)
        notifications.hub.register(recipient, websocket)
        await websocket.send_json({"type": "connected", "unread_count": count})
        while True:
            if await websocket.receive_text() == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        if recipient is not None:
            notifications.hub.unregister(recipient, websocket)
