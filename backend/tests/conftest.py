import os
import sys
from pathlib import Path

# Set test environment variables before importing app modules
# If DATABASE_URL is not already set (from docker-compose), use localhost
if "DATABASE_URL" not in os.environ:
    os.environ["DATABASE_URL"] = "postgresql+psycopg://test:test@localhost:5432/test_db"

# If API_KEY is not already set, use test key
if "API_KEY" not in os.environ:
    os.environ["API_KEY"] = "test-api-key-12345"

# Add the backend directory to sys.path so 'app' can be imported
sys.path.insert(0, str(Path(__file__).parent.parent))
