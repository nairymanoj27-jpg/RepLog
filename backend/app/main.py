from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api import (
    analytics,
    auth,
    dashboard,
    muscle_groups,
    partners,
    progression,
    recovery,
    workouts,
)
from app.config import settings
from app.errors import ApiError
from app.seed import seed_muscle_groups

logger = logging.getLogger("replog")
logging.basicConfig(level=logging.INFO)


def _validate_production_config() -> None:
    if not settings.is_production:
        return
    problems = []
    if settings.secret_key in {"dev-only-secret-change-me", "dev-only-secret-change-me-2f8a1d4c9b7e6f30a5c2d1e8b4f7a9c3"} or len(settings.secret_key) < 32:
        problems.append("SECRET_KEY must be a unique value of at least 32 characters")
    if not settings.cookie_secure:
        problems.append("COOKIE_SECURE must be true in production")
    if settings.cookie_samesite == "none" and not settings.cookie_secure:
        problems.append("SameSite=None cookies require COOKIE_SECURE=true")
    if "*" in settings.cors_origin_list:
        problems.append(
            "CORS_ORIGINS must list explicit origins; '*' is rejected by browsers "
            "when credentials are enabled"
        )
    if problems:
        raise RuntimeError("Unsafe production configuration: " + "; ".join(problems))


@asynccontextmanager
async def lifespan(app: FastAPI):
    _validate_production_config()
    seed_muscle_groups()
    logger.info("REPLOG API started (environment=%s)", settings.environment)
    yield


app = FastAPI(
    title=settings.app_name,
    description=(
        "Personal workout tracking, recovery feedback and rule-based progressive "
        "overload. All workout dates use the Asia/Kolkata calendar."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
    max_age=600,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.path.startswith(f"{settings.api_prefix}/auth"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(ApiError)
async def api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            }
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
    code = "not_found" if exc.status_code == 404 else f"http_{exc.status_code}"
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": code, "message": detail, "details": None}},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    fields = []
    for error in exc.errors():
        location = [str(part) for part in error.get("loc", []) if part != "body"]
        fields.append(
            {
                "field": ".".join(location) or "request",
                "message": error.get("msg", "Invalid value"),
                "type": error.get("type", "value_error"),
            }
        )
    message = fields[0]["message"] if fields else "Validation failed"
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "validation_error",
                "message": message,
                "details": {"fields": fields},
            }
        },
    )


@app.exception_handler(IntegrityError)
async def integrity_exception_handler(request: Request, exc: IntegrityError) -> JSONResponse:
    logger.warning("Unhandled integrity error: %s", exc)
    return JSONResponse(
        status_code=409,
        content={
            "error": {
                "code": "integrity_error",
                "message": "That change conflicts with existing data.",
                "details": None,
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "internal_error",
                "message": "Something went wrong. Please try again.",
                "details": None,
            }
        },
    )


@app.get("/health", tags=["Health"])
def health() -> dict[str, str]:
    return {"status": "ok", "service": "replog-api"}


for router in (
    auth.router,
    dashboard.router,
    muscle_groups.router,
    workouts.router,
    analytics.router,
    recovery.router,
    progression.router,
    partners.router,
):
    app.include_router(router, prefix=settings.api_prefix)
