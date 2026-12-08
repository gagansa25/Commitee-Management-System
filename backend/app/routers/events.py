from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_admin, require_staff
from ..models import Event, User
from ..schemas import EventCreate, EventOut, EventUpdate, MessageResponse
from ..services.audit import record_audit

router = APIRouter(prefix="/events", tags=["Events"])


@router.get("", response_model=list[EventOut])
def list_events(_: User = Depends(require_staff), db: Session = Depends(get_db)):
    events = db.scalars(
        select(Event).order_by(Event.event_date.desc(), Event.id.desc())
    ).all()
    return [EventOut.model_validate(event) for event in events]


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    event = Event(
        **payload.model_dump(),
        created_by=admin.id,
    )
    db.add(event)
    db.flush()
    record_audit(
        db,
        admin,
        "event.created",
        "event",
        event.id,
        {"title": event.title, "event_date": str(event.event_date)},
        request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(event)
    return EventOut.model_validate(event)


@router.patch("/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    payload: EventUpdate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(event, field, value)
    record_audit(
        db,
        admin,
        "event.updated",
        "event",
        event.id,
        payload.model_dump(exclude_unset=True),
        request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(event)
    return EventOut.model_validate(event)


@router.delete("/{event_id}", response_model=MessageResponse)
def delete_event(
    event_id: int,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found.")
    db.delete(event)
    record_audit(
        db,
        admin,
        "event.deleted",
        "event",
        event_id,
        {"title": event.title},
        request.client.host if request.client else None,
    )
    db.commit()
    return MessageResponse(message="Event deleted.")
