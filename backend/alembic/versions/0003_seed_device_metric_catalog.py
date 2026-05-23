"""seed device and metric catalog data

Revision ID: 0003
Revises: 0002
Create Date: 2026-05-23 00:20:00
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.bulk_insert(
        sa.table(
            "devices",
            sa.column("device_id", sa.String),
            sa.column("device_type", sa.String),
        ),
        [
            {"device_id": "AHU-01", "device_type": "Air Handling Unit"},
            {"device_id": "CHILLER-01", "device_type": "Chiller Unit"},
            {"device_id": "METER-ELEC-01", "device_type": "Electrical Sub-meter"},
        ],
    )

    op.bulk_insert(
        sa.table(
            "metric_types",
            sa.column("metric_type", sa.String),
            sa.column("default_unit", sa.String),
            sa.column("is_cumulative", sa.Boolean),
        ),
        [
            {"metric_type": "supply_air_temp", "default_unit": "C", "is_cumulative": False},
            {"metric_type": "return_air_temp", "default_unit": "C", "is_cumulative": False},
            {"metric_type": "humidity", "default_unit": "%RH", "is_cumulative": False},
            {"metric_type": "co2_ppm", "default_unit": "ppm", "is_cumulative": False},
            {"metric_type": "chilled_water_temp", "default_unit": "C", "is_cumulative": False},
            {"metric_type": "power_kw", "default_unit": "kW", "is_cumulative": False},
            {"metric_type": "cop", "default_unit": "ratio", "is_cumulative": False},
            {"metric_type": "power_factor", "default_unit": "PF", "is_cumulative": False},
            {
                "metric_type": "energy_kwh_cumulative",
                "default_unit": "kWh",
                "is_cumulative": True,
            },
        ],
    )

    op.execute(
        """
        INSERT INTO device_metric_map (device_id, metric_type_id)
        SELECT d.id, mt.id
        FROM (
            VALUES
                ('AHU-01', 'supply_air_temp'),
                ('AHU-01', 'return_air_temp'),
                ('AHU-01', 'humidity'),
                ('AHU-01', 'co2_ppm'),
                ('CHILLER-01', 'chilled_water_temp'),
                ('CHILLER-01', 'power_kw'),
                ('CHILLER-01', 'cop'),
                ('METER-ELEC-01', 'power_kw'),
                ('METER-ELEC-01', 'power_factor'),
                ('METER-ELEC-01', 'energy_kwh_cumulative')
        ) AS pairs(device_external_id, metric_external_type)
        JOIN devices d ON d.device_id = pairs.device_external_id
        JOIN metric_types mt ON mt.metric_type = pairs.metric_external_type
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM device_metric_map")
    op.execute("DELETE FROM metric_types")
    op.execute("DELETE FROM devices")
