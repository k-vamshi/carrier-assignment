import json
import os
import subprocess
from urllib.parse import quote_plus

import boto3


def _load_secret() -> dict[str, str]:
    secret_arn = os.environ["DB_SECRET_ARN"]
    region = os.environ.get("AWS_REGION", "us-east-1")

    sm_client = boto3.client("secretsmanager", region_name=region)
    response = sm_client.get_secret_value(SecretId=secret_arn)
    secret_payload = response.get("SecretString")
    if not secret_payload:
        raise RuntimeError("SecretString was empty for DB_SECRET_ARN")
    return json.loads(secret_payload)


def _build_alembic_url(secret: dict[str, str]) -> str:
    username = secret["username"]
    password = quote_plus(secret["password"])
    host = secret["host"]
    port = secret.get("port", 5432)
    db_name = secret.get("dbname") or os.environ.get("DATABASE_NAME", "telemetry")
    return f"postgresql+psycopg://{username}:{password}@{host}:{port}/{db_name}"


def _run_upgrade(db_url: str) -> None:
    env = os.environ.copy()
    env["ALEMBIC_DB_URL"] = db_url

    process = subprocess.run(  # noqa: S603
        ["alembic", "upgrade", "head"],
        cwd="/var/task",
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    if process.returncode != 0:
        raise RuntimeError(
            "Alembic migration failed with "
            f"exit {process.returncode}: {process.stdout}\n{process.stderr}"
        )


def handler(event: dict, context: object) -> dict[str, str]:
    _ = context
    request_type = event.get("RequestType", "Create")

    if request_type == "Delete":
        return {
            "PhysicalResourceId": "telemetry-migrations",
            "Status": "SUCCESS",
        }

    db_secret = _load_secret()
    db_url = _build_alembic_url(db_secret)
    _run_upgrade(db_url)

    return {
        "PhysicalResourceId": "telemetry-migrations",
        "Status": "SUCCESS",
    }
