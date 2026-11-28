from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import engine, get_read_db
from ..infra.cache import cache
from ..infra.partitioning import build_partition_catalog
from ..infra.rate_limit import metrics, rate_limiter
from ..models import EventOutbox, Message, PropertyListing, SwipeAction, UserProfile

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/metrics")
def get_system_metrics(db: Session = Depends(get_read_db)):
    outbox_total = db.query(EventOutbox).count()
    db_label = "PostgreSQL (Neon Serverless)" if engine.dialect.name == "postgresql" else "SQLite (WAL Mode)"
    recent_events = (
        db.query(EventOutbox)
        .order_by(EventOutbox.created_at.desc())
        .limit(8)
        .all()
    )
    return {
        "service": "FlatMate Distributed API Gateway",
        "database_engine": db_label,
        "cache": cache.stats(),
        "rate_limiter": {
            "policy": f"{rate_limiter.limit} req / {rate_limiter.window_seconds}s sliding window",
            "total_allowed": rate_limiter.total_allowed,
            "total_blocked": rate_limiter.total_blocked,
        },
        "telemetry": metrics.snapshot(),
        "outbox": {
            "total_events": outbox_total,
            "recent_events": [
                {
                    "id": e.id,
                    "event_type": e.event_type,
                    "aggregate_id": e.aggregate_id,
                    "partition_key": e.partition_key,
                    "status": e.status,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                }
                for e in recent_events
            ],
        },
        "architecture_layers": [
            {"layer": "Edge & API Gateway", "tech": "FastAPI + Sliding Window Rate Limiter + Security Headers"},
            {"layer": "Authentication", "tech": "OAuth 2.0 / OIDC + JWT Access + Rotating Refresh Tokens"},
            {"layer": "Caching Tier", "tech": "Cache-Aside (LRU+TTL / Redis-compatible) + ETag + Pattern Invalidation"},
            {"layer": "Database Scaling", "tech": "Primary/Replica Read-Split + City List Shards + Monthly Range Partitions"},
            {"layer": "Async Pipeline", "tech": "Transactional Outbox + WebSocket Fan-out + Idempotency Keys"},
        ],
    }


@router.get("/partitions")
def get_partition_overview(db: Session = Depends(get_read_db)):
    listings = db.query(PropertyListing).all()
    profiles = db.query(UserProfile).all()
    messages = db.query(Message).all()
    swipes = db.query(SwipeAction).all()
    return build_partition_catalog(listings, profiles, messages, swipes)


@router.post("/cache/flush")
def flush_cache():
    cleared = cache.flush()
    return {"status": "flushed", "cleared_keys": cleared, "cache": cache.stats()}
