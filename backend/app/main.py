from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import BASE_DIR, CORS_ORIGINS
from app.routers import (
    ahp,
    alternatives,
    calculations,
    comparison,
    conclusion,
    criteria,
    dashboard,
)

app = FastAPI(
    title="Warungin Comparative DSS API",
    description="Kelompok 6 — SPK Prioritas Pengembangan Fitur Aplikasi Startup Warungin (SAW, WP, TOPSIS, AHP-TOPSIS)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _sanitize_json_value(value: Any) -> Any:
    if isinstance(value, float):
        if math.isnan(value):
            return "NaN"
        if math.isinf(value):
            return "Infinity" if value > 0 else "-Infinity"
        return value
    if isinstance(value, dict):
        return {k: _sanitize_json_value(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_value(v) for v in value]
    if isinstance(value, (str, int, bool)) or value is None:
        return value
    return str(value)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": _sanitize_json_value(exc.errors())},
    )

app.include_router(dashboard.router)
app.include_router(criteria.router)
app.include_router(alternatives.router)
app.include_router(ahp.router)
app.include_router(calculations.router)
app.include_router(comparison.router)
app.include_router(conclusion.router)

DIST_DIR: Path = (BASE_DIR.parent / "frontend" / "dist").resolve()
ASSETS_DIR: Path = DIST_DIR / "assets"

if ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")


@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")

    index_file = DIST_DIR / "index.html"
    if not DIST_DIR.is_dir() or not index_file.is_file():
        return JSONResponse(
            content={"status": "ok", "message": "Frontend dist not built yet"}
        )

    if full_path:
        candidate = (DIST_DIR / full_path).resolve()
        if (candidate == DIST_DIR or candidate.is_relative_to(DIST_DIR)) and candidate.is_file():
            return FileResponse(candidate)

    return FileResponse(index_file)
