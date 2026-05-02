"""FastAPI application factory and startup."""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from pulmobreath.api.dependencies import get_pipeline, init_pipeline
from pulmobreath.api.routes import router

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


def create_app() -> FastAPI:
    app = FastAPI(
        title="PulmoBreath",
        description="IPF diagnosis support platform — GC-MS breath analysis",
        version="0.1.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(router, prefix="/api")

    @app.on_event("startup")
    async def startup() -> None:
        schema_path = os.environ.get(
            "BIOMARKER_SCHEMA_PATH", str(DATA_DIR / "biomarker_schema.json")
        )
        model_path = os.environ.get(
            "MODEL_PATH", str(DATA_DIR / "ipf_model.joblib")
        )
        init_pipeline(schema_path=schema_path, model_path=model_path)

    # Serve frontend if built
    if FRONTEND_DIR.exists():
        app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")

    return app


app = create_app()
