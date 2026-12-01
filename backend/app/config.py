from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "dev"  # dev | prod
    public_url: str = "http://localhost"  # external base URL, used for the OAuth redirect
    database_url: str = "postgresql+asyncpg://lifeos:lifeos@db:5432/lifeos"

    # Auth: only this Google account may log in
    allowed_email: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    secret_key: str = "change-me"
    # Skip Google login and act as ALLOWED_EMAIL. Only honoured when ENV=dev.
    dev_auth_bypass: bool = False

    # Microsoft 365 (Teams) app registration: Entra ID -> App registrations.
    # Redirect URI: PUBLIC_URL/api/microsoft/callback
    ms_client_id: str = ""
    ms_client_secret: str = ""
    ms_tenant: str = "organizations"  # or your company's tenant id

    # LLM models (see PLAN.md, open decisions)
    anthropic_api_key: str = ""
    llm_model_scoring: str = "claude-opus-5-5"
    llm_model_resume: str = "claude-opus-5-5"
    llm_model_summary: str = "claude-opus-5-5"

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"

    @property
    def psycopg_dsn(self) -> str:
        """Plain libpq DSN (for Procrastinate / psycopg), derived from DATABASE_URL."""
        return self.database_url.replace("postgresql+asyncpg://", "postgresql://", 1)

    @property
    def sync_database_url(self) -> str:
        """SQLAlchemy URL using the sync psycopg driver (for Alembic)."""
        return self.database_url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)

    @model_validator(mode="after")
    def _check_prod(self) -> "Settings":
        if self.is_prod:
            if self.secret_key == "change-me" or len(self.secret_key) < 32:
                raise ValueError("SECRET_KEY must be a long random value in prod")
            if self.dev_auth_bypass:
                raise ValueError("DEV_AUTH_BYPASS must be false in prod")
            if not (self.allowed_email and self.google_client_id and self.google_client_secret):
                raise ValueError("ALLOWED_EMAIL and Google OAuth credentials are required in prod")
        return self


settings = Settings()
