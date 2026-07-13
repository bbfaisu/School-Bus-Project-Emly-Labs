"""Deterministic safety-detection algorithms for SafeBus (no trained models).

All functions are pure so they can be unit-tested and later replaced by ML
without touching the API or realtime layers.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Optional
import math

# Tunable thresholds (upgrade to per-tenant config later).
SUDDEN_STOP_DECEL = 3.0      # m/s^2 negative spike
ROUGH_ACCEL = 3.0            # m/s^2 magnitude for harsh accel/decel
OVERTAKE_LATERAL = 2.5       # m/s^2 lateral g from lane change
OVERTAKE_FORWARD = 1.5       # m/s^2 forward surge during overtake
TRAFFIC_JAM_SPEED = 3.0      # km/h
TRAFFIC_JAM_SECONDS = 60     # sustained low speed window


@dataclass
class Ping:
    lng: float
    lat: float
    speed_kmh: Optional[float] = None
    battery_pct: Optional[int] = None
    accel_x: Optional[float] = None
    accel_y: Optional[float] = None
    accel_z: Optional[float] = None
    gyro_x: Optional[float] = None
    gyro_y: Optional[float] = None
    gyro_z: Optional[float] = None
    ts: Optional[str] = None

    @property
    def t(self) -> float:
        if not self.ts:
            return 0.0
        # ISO 8601 with optional 'Z'
        s = self.ts.replace("Z", "+00:00")
        from datetime import datetime, timezone
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()


@dataclass
class Violation:
    type: str
    severity: str
    lng: float
    lat: float
    detail: dict = field(default_factory=dict)
    ts: Optional[str] = None


def _num(v, default=None):
    if v is None or v == "":
        return default
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def _to_ping(d: dict) -> Ping:
    # ponytail: pg returns numerics as strings; coerce defensively.
    return Ping(
        lng=float(d["lng"]), lat=float(d["lat"]),
        speed_kmh=_num(d.get("speed_kmh")),
        battery_pct=_num(d.get("battery_pct")),
        accel_x=_num(d.get("accel_x")), accel_y=_num(d.get("accel_y")), accel_z=_num(d.get("accel_z")),
        gyro_x=_num(d.get("gyro_x")), gyro_y=_num(d.get("gyro_y")), gyro_z=_num(d.get("gyro_z")),
        ts=d.get("ts"),
    )


# ---- Geo helpers ---------------------------------------------------------
def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def point_to_segment_m(plat: float, plon: float, a_lat: float, a_lon: float,
                       b_lat: float, b_lon: float) -> float:
    """Min distance (m) from point P to segment AB using equirectangular approx."""
    # Project to local metres around point A.
    mx = (plon - a_lon) * 111320 * math.cos(math.radians((a_lat + plat) / 2))
    my = (plat - a_lat) * 110540
    ax = 0.0
    ay = 0.0
    bx = (b_lon - a_lon) * 111320 * math.cos(math.radians((a_lat + b_lat) / 2))
    by = (b_lat - a_lat) * 110540
    abx, aby = bx - ax, by - ay
    apx, apy = mx - ax, my - ay
    ab2 = abx * abx + aby * aby
    t = 0.0 if ab2 == 0 else max(0.0, min(1.0, (apx * abx + apy * aby) / ab2))
    cx, cy = ax + t * abx, ay + t * aby
    return math.hypot(mx - cx, my - cy)


def dist_to_route_m(plat: float, plon: float, coords: list[list[float]]) -> float:
    if not coords or len(coords) < 2:
        return 0.0
    best = float("inf")
    for i in range(len(coords) - 1):
        a_lon, a_lat = coords[i]
        b_lon, b_lat = coords[i + 1]
        d = point_to_segment_m(plat, plon, a_lat, a_lon, b_lat, b_lon)
        if d < best:
            best = d
    return best


# ---- Detectors (evaluate the latest ping / latest pair) ------------------
def detect_overspeed(pings: list[Ping], max_speed: float) -> Optional[Violation]:
    p = pings[-1]
    if p.speed_kmh is not None and p.speed_kmh > max_speed:
        return Violation("overspeed", "warning", p.lng, p.lat,
                         {"speed_kmh": round(p.speed_kmh, 1), "max_speed_kmh": max_speed}, p.ts)
    return None


def detect_sudden_stop(pings: list[Ping]) -> Optional[Violation]:
    if len(pings) < 2:
        return None
    a, b = pings[-2], pings[-1]
    if a.speed_kmh is None or b.speed_kmh is None:
        return None
    dt = b.t - a.t
    if dt <= 0 or dt > 30:
        return None
    decel = ((b.speed_kmh - a.speed_kmh) / 3.6) / dt  # m/s^2
    if decel < -SUDDEN_STOP_DECEL:
        return Violation("sudden_stop", "warning", b.lng, b.lat,
                         {"decel_mps2": round(decel, 2), "from_kmh": a.speed_kmh}, b.ts)
    return None


def detect_rough_ride(pings: list[Ping]) -> Optional[Violation]:
    if len(pings) < 2:
        return None
    a, b = pings[-2], pings[-1]
    if a.speed_kmh is None or b.speed_kmh is None:
        return None
    dt = b.t - a.t
    if dt <= 0 or dt > 30:
        return None
    accel = ((b.speed_kmh - a.speed_kmh) / 3.6) / dt
    if abs(accel) > ROUGH_ACCEL:
        return Violation("rough_ride", "info", b.lng, b.lat,
                         {"accel_mps2": round(accel, 2)}, b.ts)
    return None


def detect_overtake(pings: list[Ping]) -> Optional[Violation]:
    """Sensor-fusion: lateral g spike (lane change) + forward surge = unsafe pass."""
    p = pings[-1]
    if p.accel_x is None or p.accel_y is None:
        return None
    lateral = abs(p.accel_x)
    forward = p.accel_y
    if lateral > OVERTAKE_LATERAL and forward > OVERTAKE_FORWARD:
        sev = "critical" if lateral > 4.0 else "warning"
        return Violation("overtake", sev, p.lng, p.lat,
                         {"lateral_g": round(lateral, 2), "forward_accel": round(forward, 2)}, p.ts)
    return None


def detect_deviation(pings: list[Ping], coords: list[list[float]], deviation_m: float) -> Optional[Violation]:
    if not coords:
        return None
    p = pings[-1]
    d = dist_to_route_m(p.lat, p.lng, coords)
    if d > deviation_m:
        return Violation("deviation", "warning", p.lng, p.lat,
                         {"distance_m": round(d), "threshold_m": deviation_m}, p.ts)
    return None


def detect_traffic_jam(pings: list[Ping]) -> Optional[Violation]:
    window = [p for p in pings[-6:] if p.speed_kmh is not None]
    if len(window) < 3:
        return None
    span = window[-1].t - window[0].t
    if span < TRAFFIC_JAM_SECONDS:
        return None
    if all(p.speed_kmh < TRAFFIC_JAM_SPEED for p in window):
        p = window[-1]
        return Violation("traffic_jam", "info", p.lng, p.lat,
                         {"duration_s": round(span)}, p.ts)
    return None


def analyze(recent_pings: list[dict], max_speed: float = 60,
            deviation_m: float = 40, route_coords: Optional[list] = None) -> list[Violation]:
    pings = [_to_ping(p) for p in recent_pings if "lng" in p and "lat" in p]
    if not pings:
        return []
    out: list[Violation] = []
    for det in (
        detect_overspeed(pings, max_speed),
        detect_sudden_stop(pings),
        detect_rough_ride(pings),
        detect_overtake(pings),
        detect_deviation(pings, route_coords or [], deviation_m),
        detect_traffic_jam(pings),
    ):
        if det:
            out.append(det)
    return out


def score_trip(violations: list[dict], pings: list[dict]) -> dict:
    counts = {k: 0 for k in ("overspeed", "sudden_stop", "rough_ride", "overtake", "deviation", "traffic_jam")}
    for v in violations:
        counts[v.get("type", "")] = counts.get(v.get("type", ""), 0) + 1
    bad = counts["sudden_stop"] + counts["rough_ride"] + counts["overtake"] + counts["overspeed"]
    smoothness = max(0, 100 - bad * 8)
    speeding_penalty = min(60, counts["overspeed"] * 3)
    dev_penalty = min(30, counts["deviation"] * 2)
    driver_weekly = max(0, 100 - speeding_penalty - dev_penalty - counts["sudden_stop"] * 2 - counts["overtake"] * 3)
    return {
        "smoothness": smoothness,
        "driver_weekly": driver_weekly,
        "counts": counts,
    }
