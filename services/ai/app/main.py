from __future__ import annotations
from fastapi import FastAPI
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from .detection import analyze, score_trip

app = FastAPI(title="SafeBus AI", version="1.0.0")


class AnalyzeRequest(BaseModel):
    tenant: Dict[str, Any] = {}
    route_coords: Optional[List[List[float]]] = None
    recent_pings: List[Dict[str, Any]] = []


class ScoreRequest(BaseModel):
    violations: List[Dict[str, Any]] = []
    pings: List[Dict[str, Any]] = []


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/analyze/ping")
def analyze_ping(req: AnalyzeRequest):
    settings = req.tenant or {}
    max_speed = float(settings.get("max_speed_kmh", 60))
    deviation_m = float(settings.get("deviation_m", 40))
    violations = analyze(
        req.recent_pings,
        max_speed=max_speed,
        deviation_m=deviation_m,
        route_coords=req.route_coords,
    )
    return {"violations": [v.__dict__ for v in violations]}


@app.post("/score/trip")
def score(req: ScoreRequest):
    return score_trip(req.violations, req.pings)
