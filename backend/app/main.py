import threading
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .database import Base, SessionLocal, engine
from .infra.partitioning import ensure_postgres_partitions
from .infra.rate_limit import metrics, rate_limiter
from .routers import auth, chat, communities, discovery, groups, listings, living, profiles, safety, system
from .seed import seed_database

_init_lock = threading.Lock()
_db_initialized = False


def ensure_db_initialized() -> None:
    """Fast, idempotent DB bootstrap safe for both Uvicorn and Vercel Serverless cold starts."""
    global _db_initialized
    if _db_initialized:
        return
    with _init_lock:
        if _db_initialized:
            return
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1 FROM users LIMIT 1"))
            _db_initialized = True
            return
        except Exception:
            pass
        Base.metadata.create_all(bind=engine)
        ensure_postgres_partitions(engine)
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
        _db_initialized = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_db_initialized()
    yield


app = FastAPI(
    title="FlatMate – Shared Living Discovery Platform API",
    version="0.2.0",
    description="System-design hardened Pune Pilot API: OAuth2 + Refresh Token Rotation, Cache-Aside, Read/Write Split, Sharding/Partitioning, Outbox & Telemetry.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Cache", "X-Request-ID", "X-Process-Time-Ms", "X-RateLimit-Remaining", "ETag"],
)


@app.middleware("http")
async def observability_and_rate_limit_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    client_ip = request.client.host if request.client else "unknown"
    bucket = f"{client_ip}:{request.url.path.split('/')[2] if len(request.url.path.split('/')) > 2 else 'root'}"

    allowed, remaining, reset_in = rate_limiter.check(bucket)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={"detail": "Rate limit exceeded. Retry shortly.", "retry_after_seconds": reset_in},
            headers={"Retry-After": str(reset_in), "X-Request-ID": request_id},
        )

    start = time.perf_counter()
    if request.url.path not in {"/", "/api/health"}:
        ensure_db_initialized()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    metrics.record_request(duration_ms, response.status_code)

    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-Ms"] = str(duration_ms)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


app.include_router(auth.router)
app.include_router(profiles.router)
app.include_router(discovery.router)
app.include_router(listings.router)
app.include_router(chat.router)
app.include_router(groups.router)
app.include_router(living.router)
app.include_router(communities.router)
app.include_router(safety.router)
app.include_router(system.router)


@app.get("/")
def root():
    return {
        "service": "FlatMate – Shared Living Discovery Platform API",
        "version": "0.2.0",
        "pilot_city": "Pune",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health():
    db_status = "ok"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {type(exc).__name__}"
    return {
        "status": "ok",
        "pilot_city": "Pune",
        "service": "FlatMate MVP",
        "version": "0.2.0",
        "database_dialect": engine.dialect.name,
        "database_status": db_status,
    }
