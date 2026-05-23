import os
from functools import lru_cache

from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()


class Settings(BaseModel):
    app_name: str = os.getenv("APP_NAME", "Device Telemetry API")
    app_env: str = os.getenv("APP_ENV", "dev")
    database_url: str = os.getenv("DATABASE_URL", "")
    database_name: str = os.getenv("DATABASE_NAME", "telemetry")
    db_secret_arn: str = os.getenv("DB_SECRET_ARN", "")
    cors_origins: str = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    aws_region: str = os.getenv("AWS_REGION", "us-east-1")
    api_key: str = os.getenv("API_KEY", "")
    api_key_secret_arn: str = os.getenv("API_KEY_SECRET_ARN", "")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
