from typing import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import get_db
from .models import Member, User
from .security import decode_access_token
from .services.contributions import ensure_member_profile

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate authentication credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_access_token(token)
        if payload.get("type") != "access":
            raise credentials_exception
        user_id = int(payload.get("sub", ""))
    except (jwt.PyJWTError, TypeError, ValueError):
        raise credentials_exception

    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise credentials_exception
    return user


def require_roles(*roles: str) -> Callable:
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return current_user

    return role_checker


require_admin = require_roles("admin")
require_staff = require_roles("admin", "treasurer")


def get_current_member(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Member:
    member = db.scalar(select(Member).where(Member.user_id == current_user.id))
    if member:
        return member
    # Staff accounts created during bootstrap have no member profile yet.
    # Creating it on first use lets administrators and treasurers pay their
    # own monthly contribution from the personal dashboard.
    if current_user.role in ("admin", "treasurer"):
        return ensure_member_profile(db, current_user)
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No member profile is linked to this account.",
    )
