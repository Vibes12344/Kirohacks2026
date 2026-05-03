"""FastAPI application factory and startup."""

from __future__ import annotations

import os
from pathlib import Path

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from pulmobreath.api.dependencies import get_pipeline, init_pipeline
from pulmobreath.api.routes import router

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Startup / shutdown lifecycle hook."""
    schema_path = os.environ.get(
        "BIOMARKER_SCHEMA_PATH", str(DATA_DIR / "biomarker_schema.json")
    )
    model_path = os.environ.get(
        "MODEL_PATH", str(DATA_DIR / "ipf_model.joblib")
    )
    init_pipeline(schema_path=schema_path, model_path=model_path)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="PulmoBreath",
        description="IPF diagnosis support platform — GC-MS breath analysis",
        version="0.1.0",
        lifespan=lifespan,
    )

    # CORS — restrict to known origins in production; fall back to localhost for dev.
    allowed_origins = os.environ.get(
        "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
    ).split(",")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in allowed_origins],
        allow_credentials=True,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    app.include_router(router, prefix="/api")

    # Serve frontend if built — SPA fallback for client-side routing.
    if FRONTEND_DIR.exists():
        index_html = FRONTEND_DIR / "index.html"

        # Mount static assets (JS, CSS, images) from the dist folder.
        app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIR / "assets")), name="assets")

        # Serve files in the public root (favicon, logo, etc.)
        @app.get("/{full_path:path}")
        async def spa_fallback(full_path: str) -> FileResponse:
            """Serve static files if they exist, otherwise fall back to index.html for SPA routing."""
            file_path = FRONTEND_DIR / full_path
            if full_path and file_path.is_file():
                return FileResponse(file_path)
            return FileResponse(index_html)

    return app


app = create_app()
