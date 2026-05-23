import json
from urllib.parse import quote_plus

import boto3
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings

settings = get_settings()


def _build_database_url() -> str:
    if settings.database_url:
        return settings.database_url

    if not settings.db_secret_arn:
        raise RuntimeError(
            "DATABASE_URL is not set and DB_SECRET_ARN is missing. "
            "Set DATABASE_URL for local runs or DB_SECRET_ARN for AWS deployments."
        )

    sm_client = boto3.client("secretsmanager", region_name=settings.aws_region)
    secret_response = sm_client.get_secret_value(SecretId=settings.db_secret_arn)
    secret_payload = secret_response.get("SecretString")
    if not secret_payload:
        raise RuntimeError("Secrets Manager value for DB_SECRET_ARN is empty")

    secret_json = json.loads(secret_payload)
    username = secret_json["username"]
    password = quote_plus(secret_json["password"])
    host = secret_json["host"]
    port = secret_json.get("port", 5432)
    db_name = secret_json.get("dbname") or settings.database_name

    return f"postgresql+psycopg://{username}:{password}@{host}:{port}/{db_name}"


database_url = _build_database_url()

engine = create_async_engine(
    database_url,
    pool_pre_ping=True,
)

SessionLocal = async_sessionmaker(
    bind=engine,
    expire_on_commit=False,
    class_=AsyncSession,
)


async def get_db() -> AsyncSession:
    async with SessionLocal() as session:
        yield session
