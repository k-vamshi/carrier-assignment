"""create telemetry catalog tables

Revision ID: 0001
Revises:
Create Date: 2026-05-23 00:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "devices",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("device_id", sa.String(length=64), nullable=False),
        sa.Column("device_type", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("device_id", name="uq_devices_device_id"),
    )

    op.create_table(
        "metric_types",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("metric_type", sa.String(length=64), nullable=False),
        sa.Column("default_unit", sa.String(length=32), nullable=False),
        sa.Column("is_cumulative", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("metric_type", name="uq_metric_types_metric_type"),
    )

    op.create_table(
        "device_metric_map",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("device_id", sa.BigInteger(), nullable=False),
        sa.Column("metric_type_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["device_id"],
            ["devices.id"],
            name="fk_device_metric_map_device",
        ),
        sa.ForeignKeyConstraint(
            ["metric_type_id"],
            ["metric_types.id"],
            name="fk_device_metric_map_metric",
        ),
        sa.UniqueConstraint(
            "device_id",
            "metric_type_id",
            name="uq_device_metric_map_device_metric",
        ),
    )

    op.create_index(
        "idx_device_metric_map_metric_type",
        "device_metric_map",
        ["metric_type_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("idx_device_metric_map_metric_type", table_name="device_metric_map")

    op.drop_table("device_metric_map")
    op.drop_table("metric_types")
    op.drop_table("devices")
