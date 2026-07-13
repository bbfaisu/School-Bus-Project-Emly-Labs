from app.detection import (
    analyze, score_trip, detect_overspeed, detect_overtake,
    dist_to_route_m, _to_ping,
)


def _ping(**kw):
    base = {"lng": 74.8, "lat": 34.08, "speed_kmh": 40, "ts": "2026-01-01T10:00:00Z"}
    base.update(kw)
    return base


def test_overspeed_detected():
    pings = [_ping(speed_kmh=80)]
    v = detect_overspeed([_to_ping(p) for p in pings], 50)
    assert v is not None and v.type == "overspeed"


def test_overspeed_not_triggered_within_limit():
    pings = [_ping(speed_kmh=45)]
    assert detect_overspeed([_to_ping(p) for p in pings], 50) is None


def test_sudden_stop():
    a = _ping(speed_kmh=60, ts="2026-01-01T10:00:00Z")
    b = _ping(speed_kmh=0, ts="2026-01-01T10:00:02Z")  # -30 km/h in 2s => -4.17 m/s^2
    v = analyze([a, b], max_speed=50)
    types = [x.type for x in v]
    assert "sudden_stop" in types


def test_overtake_sensor_fusion():
    p = _ping(accel_x=3.0, accel_y=2.0)  # lateral + forward surge
    v = detect_overtake([_to_ping(p)])
    assert v is not None and v.type == "overtake"


def test_overtake_requires_both_axes():
    p = _ping(accel_x=3.0, accel_y=0.2)  # lateral only, no forward surge
    assert detect_overtake([_to_ping(p)]) is None


def test_deviation():
    route = [[74.80, 34.08], [74.81, 34.09]]
    # point ~200m off the line
    pings = [_ping(lng=74.80, lat=34.082)]
    v = analyze(pings, max_speed=50, deviation_m=40, route_coords=route)
    assert any(x.type == "deviation" for x in v)


def test_dist_to_route_zero_on_line():
    route = [[74.80, 34.08], [74.81, 34.09]]
    d = dist_to_route_m(34.085, 74.805, route)
    assert d < 50


def test_score_trip():
    violations = [{"type": "overspeed"}, {"type": "overspeed"}, {"type": "sudden_stop"}]
    s = score_trip(violations, [])
    assert 0 <= s["smoothness"] <= 100
    assert 0 <= s["driver_weekly"] <= 100
    assert s["counts"]["overspeed"] == 2
