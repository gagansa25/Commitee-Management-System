from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Member, User, utcnow
from ..schemas import (
    AuthResponse,
    ChangePasswordRequest,
    LoginRequest,
    MemberOut,
    MessageResponse,
    RegisterPendingOut,
    RegisterRequest,
    UserOut,
)
from ..security import create_access_token, hash_password, verify_password
from ..timeutils import local_today
from ..services.audit import record_audit

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _auth_response(user: User, member: Member | None) -> AuthResponse:
    return AuthResponse(
        access_token=create_access_token(user.id, user.role),
        user=UserOut.model_validate(user),
        member=MemberOut.model_validate(member) if member else None,
    )


@router.post("/register", response_model=RegisterPendingOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role="member",
        is_active=False,
    )
    db.add(user)
    db.flush()

    member = Member(
        user_id=user.id,
        member_code=f"MSB-{local_today().year}-{user.id:05d}",
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        address=payload.address.strip() if payload.address else None,
        join_date=local_today(),
        status="pending",
        monthly_contribution=settings.monthly_contribution,
    )
    db.add(member)
    db.flush()
    record_audit(
        db,
        user,
        "member.registration_requested",
        "member",
        member.id,
        {"member_code": member.member_code},
        request.client.host if request.client else None,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    return RegisterPendingOut(
        message="Registration submitted. An administrator must approve your account before you can sign in.",
        member_code=member.member_code,
    )


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    if not user.is_active:
        member = db.scalar(select(Member).where(Member.user_id == user.id))
        if member and member.status == "pending":
            raise HTTPException(
                status_code=403,
                detail="Your registration is awaiting administrator approval.",
            )
        raise HTTPException(status_code=403, detail="This account has been deactivated.")
    user.last_login_at = utcnow()
    record_audit(
        db,
        user,
        "auth.login",
        "user",
        user.id,
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    member = db.scalar(select(Member).where(Member.user_id == user.id))
    return _auth_response(user, member)


@router.get("/me", response_model=AuthResponse)
def me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    member = db.scalar(select(Member).where(Member.user_id == current_user.id))
    return _auth_response(current_user, member)


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if not any(c.isalpha() for c in payload.new_password) or not any(
        c.isdigit() for c in payload.new_password
    ):
        raise HTTPException(
            status_code=422, detail="New password must contain at least one letter and one number."
        )
    current_user.password_hash = hash_password(payload.new_password)
    record_audit(db, current_user, "auth.password_changed", "user", current_user.id)
    db.commit()
    return MessageResponse(message="Password changed successfully.")
