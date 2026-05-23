#!/usr/bin/env python3
"""Telemetry data generator for the Device Telemetry assignment.

This script recreates the expected behavior from the assignment brief:
- fixed device catalog and metric set
- realistic daily signal + occupancy boosts + Gaussian noise
- optional anomaly injection
- batched POST ingest calls
- dry-run output for payload inspection
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Iterable
from urllib import error, request


@dataclass(frozen=True)
class MetricProfile:
    unit: str
    baseline: float
    amplitude: float
    noise_std: float
    occupancy_boost: float
    anomaly_sigma: float
    cumulative: bool = False


DEVICE_CATALOG: dict[str, dict[str, object]] = {
    "AHU-01": {
        "type": "Air Handling Unit",
        "metrics": {
            "supply_air_temp": MetricProfile(
                "C",
                baseline=14.5,
                amplitude=1.8,
                noise_std=0.25,
                occupancy_boost=-0.4,
                anomaly_sigma=4.0,
            ),
            "return_air_temp": MetricProfile(
                "C",
                baseline=22.0,
                amplitude=2.2,
                noise_std=0.35,
                occupancy_boost=0.7,
                anomaly_sigma=4.0,
            ),
            "humidity": MetricProfile(
                "%RH",
                baseline=46.0,
                amplitude=7.0,
                noise_std=1.2,
                occupancy_boost=2.5,
                anomaly_sigma=3.5,
            ),
            "co2_ppm": MetricProfile(
                "ppm",
                baseline=560.0,
                amplitude=120.0,
                noise_std=18.0,
                occupancy_boost=180.0,
                anomaly_sigma=3.0,
            ),
        },
    },
    "CHILLER-01": {
        "type": "Chiller Unit",
        "metrics": {
            "chilled_water_temp": MetricProfile(
                "C",
                baseline=6.0,
                amplitude=1.1,
                noise_std=0.2,
                occupancy_boost=-0.2,
                anomaly_sigma=3.5,
            ),
            "power_kw": MetricProfile(
                "kW",
                baseline=210.0,
                amplitude=40.0,
                noise_std=7.5,
                occupancy_boost=48.0,
                anomaly_sigma=3.2,
            ),
            "cop": MetricProfile(
                "ratio",
                baseline=4.7,
                amplitude=0.5,
                noise_std=0.08,
                occupancy_boost=0.15,
                anomaly_sigma=2.8,
            ),
        },
    },
    "METER-ELEC-01": {
        "type": "Electrical Sub-meter",
        "metrics": {
            "power_kw": MetricProfile(
                "kW",
                baseline=120.0,
                amplitude=35.0,
                noise_std=10.0,
                occupancy_boost=70.0,
                anomaly_sigma=3.0,
            ),
            "power_factor": MetricProfile(
                "PF",
                baseline=0.96,
                amplitude=0.02,
                noise_std=0.01,
                occupancy_boost=-0.01,
                anomaly_sigma=4.0,
            ),
            "energy_kwh_cumulative": MetricProfile(
                "kWh",
                baseline=0.0,
                amplitude=0.0,
                noise_std=0.0,
                occupancy_boost=0.0,
                anomaly_sigma=2.5,
                cumulative=True,
            ),
        },
    },
}


def _iso_utc(ts: datetime) -> str:
    return ts.astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _normalize_url(url: str) -> str:
    raw = url.strip().rstrip("/")
    if raw.startswith("http://") or raw.startswith("https://"):
        return raw
    return f"http://{raw}"


def _is_occupied(ts: datetime) -> bool:
    return ts.weekday() < 5 and 8 <= ts.hour < 18


def _diurnal_signal(ts: datetime) -> float:
    # One cycle per 24h; phase-shift to put daytime highs after midday.
    minutes = ts.hour * 60 + ts.minute
    return math.sin((2 * math.pi * minutes / (24 * 60)) - math.pi / 3)


def _inject_anomaly(
    value: float, profile: MetricProfile, anomaly_rate: float, rng: random.Random
) -> float:
    if anomaly_rate <= 0:
        return value
    if rng.random() >= anomaly_rate:
        return value
    spike = rng.gauss(0.0, profile.anomaly_sigma * max(profile.noise_std, 1.0))
    return value + spike


def _instantaneous_value(
    ts: datetime, profile: MetricProfile, anomaly_rate: float, rng: random.Random
) -> float:
    value = profile.baseline + (profile.amplitude * _diurnal_signal(ts))
    if _is_occupied(ts):
        value += profile.occupancy_boost
    value += rng.gauss(0.0, profile.noise_std)
    value = _inject_anomaly(value, profile, anomaly_rate, rng)
    return round(value, 4)


def _positive_power_kw(
    ts: datetime, profile: MetricProfile, anomaly_rate: float, rng: random.Random
) -> float:
    return max(0.0, _instantaneous_value(ts, profile, anomaly_rate, rng))


def _iter_timestamps(
    start: datetime, end: datetime, step: timedelta
) -> Iterable[datetime]:
    cursor = start
    while cursor <= end:
        yield cursor
        cursor += step


def _resolve_selected_devices(devices: list[str] | None) -> list[str]:
    if not devices:
        return list(DEVICE_CATALOG.keys())

    unknown = [device for device in devices if device not in DEVICE_CATALOG]
    if unknown:
        raise ValueError(f"Unknown device id(s): {', '.join(unknown)}")
    return devices


def _resolve_selected_metrics(
    selected_devices: list[str], metrics: list[str] | None
) -> set[str] | None:
    if not metrics:
        return None

    known_metrics = {
        metric
        for device_id in selected_devices
        for metric in DEVICE_CATALOG[device_id]["metrics"].keys()  # type: ignore[union-attr]
    }
    unknown = [metric for metric in metrics if metric not in known_metrics]
    if unknown:
        raise ValueError(
            f"Unknown metric type(s) for selected devices: {', '.join(unknown)}"
        )
    return set(metrics)


def generate_device_readings(
    *,
    device_id: str,
    start: datetime,
    end: datetime,
    step: timedelta,
    anomaly_rate: float,
    metric_filter: set[str] | None,
    rng: random.Random,
) -> list[dict[str, object]]:
    spec = DEVICE_CATALOG[device_id]
    metrics: dict[str, MetricProfile] = spec["metrics"]  # type: ignore[assignment]

    cumulative_state: dict[str, float] = {}
    for metric_type, profile in metrics.items():
        if profile.cumulative:
            cumulative_state[metric_type] = rng.uniform(0.0, 400.0)

    readings: list[dict[str, object]] = []
    hours_per_step = step.total_seconds() / 3600.0

    for ts in _iter_timestamps(start, end, step):
        for metric_type, profile in metrics.items():
            if metric_filter and metric_type not in metric_filter:
                continue

            if profile.cumulative:
                power_profile = metrics.get("power_kw")
                if power_profile is None:
                    raise ValueError(
                        f"Device {device_id} lacks power_kw required for cumulative energy"
                    )
                power_kw = _positive_power_kw(ts, power_profile, anomaly_rate, rng)
                increment = power_kw * hours_per_step
                cumulative_state[metric_type] += max(0.0, increment)
                value = round(cumulative_state[metric_type], 4)
            elif metric_type == "power_factor":
                value = _instantaneous_value(ts, profile, anomaly_rate, rng)
                value = round(min(1.0, max(0.7, value)), 4)
            elif metric_type == "co2_ppm":
                value = _instantaneous_value(ts, profile, anomaly_rate, rng)
                value = round(max(300.0, value), 4)
            elif metric_type == "humidity":
                value = _instantaneous_value(ts, profile, anomaly_rate, rng)
                value = round(min(100.0, max(5.0, value)), 4)
            else:
                value = _instantaneous_value(ts, profile, anomaly_rate, rng)

            readings.append(
                {
                    "metric_type": metric_type,
                    "value": value,
                    "unit": profile.unit,
                    "timestamp": _iso_utc(ts),
                }
            )

    return readings


def iter_batched_payloads(
    readings: list[dict[str, object]], batch_size: int
) -> Iterable[list[dict[str, object]]]:
    for index in range(0, len(readings), batch_size):
        yield readings[index : index + batch_size]


def post_payload(
    base_url: str, device_id: str, payload: dict[str, object], api_key: str | None
) -> int:
    endpoint = f"{base_url}/devices/{device_id}/metrics"
    body = json.dumps(payload).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["X-API-Key"] = api_key

    req = request.Request(endpoint, data=body, headers=headers, method="POST")
    with request.urlopen(req, timeout=30) as response:  # nosec B310
        return response.status


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate and ingest telemetry data for assignment endpoints"
    )
    parser.add_argument(
        "--url", default="http://localhost:8000", help="Base URL of API"
    )
    parser.add_argument(
        "--days", type=int, default=7, help="Historical lookback window in days"
    )
    parser.add_argument(
        "--interval", type=int, default=5, help="Minutes between readings"
    )
    parser.add_argument(
        "--batch-size", type=int, default=50, help="Readings per POST request"
    )
    parser.add_argument("--devices", nargs="+", help="Optional device IDs to generate")
    parser.add_argument(
        "--metrics", nargs="+", help="Optional metric types to generate"
    )
    parser.add_argument(
        "--anomaly-rate",
        type=float,
        default=0.01,
        help="Anomaly probability per reading, from 0.0 to 1.0",
    )
    parser.add_argument(
        "--dry-run", action="store_true", help="Print payloads instead of posting"
    )
    parser.add_argument(
        "--list-devices", action="store_true", help="Print known devices and exit"
    )
    parser.add_argument(
        "--list-metrics",
        action="store_true",
        help="Print known metric profiles and exit",
    )
    parser.add_argument(
        "--api-key",
        default=os.getenv("TELEMETRY_API_KEY"),
        help="API key sent as X-API-Key header",
    )
    parser.add_argument(
        "--seed", type=int, default=42, help="Random seed for reproducible datasets"
    )
    return parser.parse_args(argv)


def print_devices() -> None:
    for device_id, spec in DEVICE_CATALOG.items():
        print(f"{device_id}: {spec['type']}")


def print_metrics() -> None:
    for device_id, spec in DEVICE_CATALOG.items():
        print(f"{device_id} ({spec['type']}):")
        metrics: dict[str, MetricProfile] = spec["metrics"]  # type: ignore[assignment]
        for metric_type, profile in metrics.items():
            mode = "cumulative" if profile.cumulative else "instantaneous"
            print(f"  - {metric_type} [{profile.unit}] ({mode})")


def run(args: argparse.Namespace) -> int:
    if args.list_devices:
        print_devices()
        return 0

    if args.list_metrics:
        print_metrics()
        return 0

    if args.days <= 0:
        raise ValueError("--days must be > 0")
    if args.interval <= 0:
        raise ValueError("--interval must be > 0")
    if args.batch_size <= 0:
        raise ValueError("--batch-size must be > 0")
    if not (0.0 <= args.anomaly_rate <= 1.0):
        raise ValueError("--anomaly-rate must be between 0.0 and 1.0")

    base_url = _normalize_url(args.url)
    rng = random.Random(args.seed)

    selected_devices = _resolve_selected_devices(args.devices)
    metric_filter = _resolve_selected_metrics(selected_devices, args.metrics)

    end = datetime.now(tz=UTC).replace(second=0, microsecond=0)
    start = end - timedelta(days=args.days)
    step = timedelta(minutes=args.interval)

    total_readings = 0
    total_batches = 0

    for device_id in selected_devices:
        readings = generate_device_readings(
            device_id=device_id,
            start=start,
            end=end,
            step=step,
            anomaly_rate=args.anomaly_rate,
            metric_filter=metric_filter,
            rng=rng,
        )

        for batch in iter_batched_payloads(readings, args.batch_size):
            payload = {"readings": batch}
            total_batches += 1
            total_readings += len(batch)

            if args.dry_run:
                print(
                    json.dumps(
                        {
                            "device_id": device_id,
                            "endpoint": f"{base_url}/devices/{device_id}/metrics",
                            "payload": payload,
                        },
                        separators=(",", ":"),
                    )
                )
                continue

            try:
                status_code = post_payload(base_url, device_id, payload, args.api_key)
                print(
                    f"POST /devices/{device_id}/metrics -> {status_code} ({len(batch)} readings)"
                )
            except error.HTTPError as exc:
                body = exc.read().decode("utf-8", errors="replace")
                print(f"HTTP error for {device_id}: {exc.code} {body}", file=sys.stderr)
                return 1
            except error.URLError as exc:
                print(f"Network error for {device_id}: {exc}", file=sys.stderr)
                return 1

    mode = "dry-run" if args.dry_run else "posted"
    print(f"Completed {mode}: {total_readings} readings in {total_batches} batches")
    return 0


def main() -> int:
    try:
        args = parse_args(sys.argv[1:])
        return run(args)
    except ValueError as exc:
        print(f"Invalid arguments: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
