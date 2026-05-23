import json
from functools import lru_cache

import boto3

from app.core.config import get_settings


@lru_cache(maxsize=1)
def get_expected_api_key() -> str:
    settings = get_settings()
    if settings.api_key:
        return settings.api_key

    if not settings.api_key_secret_arn:
        return ""

    sm_client = boto3.client("secretsmanager", region_name=settings.aws_region)
    response = sm_client.get_secret_value(SecretId=settings.api_key_secret_arn)
    secret_payload = response.get("SecretString")
    if not secret_payload:
        return ""

    secret_json = json.loads(secret_payload)
    return str(secret_json.get("api_key", ""))
