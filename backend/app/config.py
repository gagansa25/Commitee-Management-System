import os
from functools import lru_cache
from decimal import Decimal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", case_sensitive=False, extra="ignore"
    )

    app_name: str = "Maa Singha Bahini Committee, Dulhapali"
    app_env: str = "development"
    api_prefix: str = "/api"
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    database_url: str = (
        "mysql+pymysql://msb_user:msb_password@127.0.0.1:3306/"
        "maa_singha_bahini?charset=utf8mb4"
    )

    jwt_secret: str = "change-this-development-secret-before-production-use"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24

    seed_admin_email: str = "admin@maasinghabahini.org"
    seed_admin_password: str = "ChangeMe@2026"
    seed_admin_name: str = "Committee Administrator"

    monthly_contribution: Decimal = Decimal("100.00")
    due_day: int = 10
    reminder_day: int = 5
    upi_id: str = "maasinghabahini@upi"
    upi_payee_name: str = "Maa Singha Bahini Committee"
    # Optional: your own UPI QR image (e.g. /uploads/payment-qr.png).
    # When set, this image is shown instead of the auto-generated QR code.
    payment_qr_url: str = ""

    scheduler_enabled: bool = True
    auto_reminders_enabled: bool = True
    timezone: str = "Asia/Kolkata"

    # Serverless / Vercel
    # Set to false after the first deployment has created the schema.
    auto_create_schema: bool = True
    # Set to false on serverless once the first admin/month exists; cron handles it.
    run_startup_bootstrap: bool = True
    # Shared secret Vercel Cron sends as "Authorization: Bearer <secret>".
    cron_secret: str = ""
    # Vercel Blob storage for receipts. Store must match this access mode.
    blob_access: str = "public"

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "notifications@maasinghabahini.org"
    smtp_use_tls: bool = True

    whatsapp_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_api_version: str = "v22.0"

    # ---- Razorpay Checkout ----
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    razorpay_api_base: str = "https://api.razorpay.com/v1"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_serverless(self) -> bool:
        """True when running inside a Vercel Function."""
        return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))

    @property
    def blob_enabled(self) -> bool:
        """Vercel injects BLOB_STORE_ID; local dev uses BLOB_READ_WRITE_TOKEN."""
        return bool(
            os.getenv("BLOB_READ_WRITE_TOKEN") or os.getenv("BLOB_STORE_ID")
        )

    @property
    def max_upload_bytes(self) -> int:
        # Vercel Functions reject request bodies over 4.5 MB.
        return 4 * 1024 * 1024 if self.is_serverless else 10 * 1024 * 1024

    @property
    def email_enabled(self) -> bool:
        return bool(self.smtp_host and self.smtp_user and self.smtp_password)

    @property
    def whatsapp_enabled(self) -> bool:
        return bool(self.whatsapp_token and self.whatsapp_phone_number_id)

    @property
    def razorpay_enabled(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
