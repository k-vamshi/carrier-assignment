"""create telemetry readings table

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-23 00:10:00
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "telemetry_readings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("device_metric_map_id", sa.BigInteger(), nullable=False),
        sa.Column("unit", sa.String(length=32), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["device_metric_map_id"],
            ["device_metric_map.id"],
            name="fk_telemetry_readings_device_metric",
        ),
    )

    op.create_index(
        "idx_device_metric_timestamp",
        "telemetry_readings",
        ["device_metric_map_id", "timestamp"],
    )
    op.create_index(
        "idx_telemetry_device_timestamp",
        "telemetry_readings",
        ["device_metric_map_id", "timestamp"],
        unique=False,
    )
    op.create_index(
        "idx_telemetry_timestamp",
        "telemetry_readings",
        ["timestamp"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("idx_telemetry_timestamp", table_name="telemetry_readings")
    op.drop_index("idx_telemetry_device_timestamp", table_name="telemetry_readings")
    op.drop_index("idx_device_metric_timestamp", table_name="telemetry_readings")
    op.drop_table("telemetry_readings")
