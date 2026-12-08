import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .bootstrap import ensure_current_month, ensure_initial_admin
from .config import settings
from .database import Base, engine
from .routers import (
    admin,
    auth,
    events,
    expenses,
    funds,
    internal,
    member,
    payments,
    public,
    reports,
    uploads,
)
from .scheduler import start_scheduler, stop_scheduler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s - %(message)s",
)
logger = logging.getLogger(__name__)

IS_PRODUCTION = settings.app_env.lower() == "production"


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.auto_create_schema:
        Base.metadata.create_all(bind=engine)
    ensure_initial_admin()
    if settings.run_startup_bootstrap:
        ensure_current_month()
    if settings.is_serverless and settings.scheduler_enabled:
        logger.warning(
            "SCHEDULER_ENABLED is true in serverless mode; the in-process "
            "scheduler is skipped. Use Vercel Cron (/api/internal/cron)."
        )
    if IS_PRODUCTION:
        if settings.is_serverless and settings.is_sqlite:
            logger.error(
                "DEPLOY: SQLite is not persistent on Vercel. Set DATABASE_URL to a "
                "managed Postgres/MySQL URL; data written to dev.db will be lost."
            )
        if settings.is_serverless and (
            "127.0.0.1" in settings.database_url or "localhost" in settings.database_url
        ):
            logger.error(
                "DEPLOY: DATABASE_URL still points at localhost. Set DATABASE_URL "
                "(or attach a Vercel Postgres/Neon store) before using the app."
            )
        if settings.jwt_secret.startswith("change-this") or len(settings.jwt_secret) < 32:
            logger.error(
                "SECURITY: JWT_SECRET is weak or still the development default. "
                "Generate a new secret before accepting real users."
            )
        if "localhost" in settings.frontend_url or "127.0.0.1" in settings.cors_origins:
            logger.warning(
                "SECURITY: FRONTEND_URL/CORS_ORIGINS still point at localhost. "
                "Set the public HTTPS domain before launch."
            )
        if settings.blob_enabled and settings.blob_access != "public":
            logger.warning(
                "BLOB_ACCESS is not 'public'; receipt links will not open in the "
                "browser without authentication. Use a public Blob store."
            )
    if not settings.is_serverless:
        start_scheduler()
    yield
    if not settings.is_serverless:
        stop_scheduler()


app = FastAPI(
    title=settings.app_name,
    description="Committee contribution management, transparency, and reporting API.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(self), geolocation=(), microphone=()"
    )
    if IS_PRODUCTION:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response

app.include_router(public.router, prefix=settings.api_prefix)
app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(member.router, prefix=settings.api_prefix)
app.include_router(payments.router, prefix=settings.api_prefix)
app.include_router(admin.router, prefix=settings.api_prefix)
app.include_router(expenses.router, prefix=settings.api_prefix)
app.include_router(funds.router, prefix=settings.api_prefix)
app.include_router(events.router, prefix=settings.api_prefix)
app.include_router(reports.router, prefix=settings.api_prefix)
app.include_router(uploads.router, prefix=settings.api_prefix)
app.include_router(internal.router, prefix=settings.api_prefix)

if not settings.is_serverless:
    Path("uploads").mkdir(exist_ok=True)
    app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


@app.get("/api")
def api_root():
    return {
        "name": settings.app_name,
        "status": "running",
        "docs": "/docs",
        "health": "/api/public/health",
    }


@app.get("/")
def root():
    return JSONResponse(
        {
            "name": settings.app_name,
            "message": "API is running. The React app is served separately in development.",
        }
    )
