import hashlib
from datetime import datetime, timezone
from typing import Any, Dict, List

CITY_SHARDS = {
    "pune": {"shard_id": "shard-west-01", "region": "ap-south-1a", "status": "ACTIVE_PILOT"},
    "mumbai": {"shard_id": "shard-west-01", "region": "ap-south-1a", "status": "STANDBY_PARTITION"},
    "bengaluru": {"shard_id": "shard-south-02", "region": "ap-south-1b", "status": "STANDBY_PARTITION"},
    "hyderabad": {"shard_id": "shard-south-02", "region": "ap-south-1b", "status": "STANDBY_PARTITION"},
    "delhi ncr": {"shard_id": "shard-north-03", "region": "ap-south-1c", "status": "STANDBY_PARTITION"},
}


def resolve_city_shard(city: str) -> Dict[str, str]:
    key = (city or "pune").strip().lower()
    if key in CITY_SHARDS:
        return {"city": city or "Pune", **CITY_SHARDS[key]}
    # Consistent hash fallback for any new expansion city
    digest = int(hashlib.sha256(key.encode("utf-8")).hexdigest(), 16)
    shard_num = (digest % 3) + 1
    return {
        "city": city,
        "shard_id": f"shard-auto-0{shard_num}",
        "region": f"ap-south-1{chr(96 + shard_num)}",
        "status": "HASH_ROUTED",
    }


def resolve_time_partition(dt: datetime = None) -> str:
    target = dt or datetime.now(timezone.utc)
    return f"p_{target.strftime('%Y_%m')}"


POSTGRES_PARTITIONING_DDL = """-- 1. List Partitioning by City for Listings & Profiles (Horizontal Locality Isolation)
CREATE TABLE IF NOT EXISTS property_listings_partitioned (
    id              BIGSERIAL,
    city            TEXT NOT NULL,
    locality        TEXT NOT NULL,
    owner_id        BIGINT NOT NULL,
    rent_monthly    INTEGER NOT NULL,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, city)
) PARTITION BY LIST (city);

CREATE TABLE IF NOT EXISTS property_listings_pune       PARTITION OF property_listings_partitioned FOR VALUES IN ('Pune');
CREATE TABLE IF NOT EXISTS property_listings_bengaluru  PARTITION OF property_listings_partitioned FOR VALUES IN ('Bengaluru');
CREATE TABLE IF NOT EXISTS property_listings_mumbai     PARTITION OF property_listings_partitioned FOR VALUES IN ('Mumbai');
CREATE TABLE IF NOT EXISTS property_listings_hyderabad  PARTITION OF property_listings_partitioned FOR VALUES IN ('Hyderabad');
CREATE TABLE IF NOT EXISTS property_listings_delhi      PARTITION OF property_listings_partitioned FOR VALUES IN ('Delhi NCR');

CREATE INDEX IF NOT EXISTS idx_listings_pune_lookup ON property_listings_pune (locality, is_active, rent_monthly);

-- 2. Monthly Range Partitioning for High-Volume Append Tables (Messages & Swipes)
CREATE TABLE IF NOT EXISTS messages_partitioned (
    id              BIGSERIAL,
    conversation_id BIGINT NOT NULL,
    sender_id       BIGINT NOT NULL,
    content         TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS messages_2026_11 PARTITION OF messages_partitioned
    FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE IF NOT EXISTS messages_2026_12 PARTITION OF messages_partitioned
    FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

CREATE INDEX IF NOT EXISTS idx_messages_conv_cursor ON messages_partitioned (conversation_id, created_at DESC, id DESC);
"""


def ensure_postgres_partitions(engine: Any) -> None:
    """Apply declarative PostgreSQL LIST & RANGE partition tables idempotently when running on Postgres."""
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as conn:
        for stmt in POSTGRES_PARTITIONING_DDL.split(";"):
            clean = stmt.strip()
            if clean:
                conn.exec_driver_sql(clean)


def build_partition_catalog(listings: List[Any], profiles: List[Any], messages: List[Any], swipes: List[Any]) -> Dict[str, Any]:
    city_counts: Dict[str, int] = {"Pune": 0, "Bengaluru": 0, "Mumbai": 0, "Hyderabad": 0, "Delhi NCR": 0}
    for lst in listings:
        c = lst.city or "Pune"
        city_counts[c] = city_counts.get(c, 0) + 1
    for prof in profiles:
        c = prof.city or "Pune"
        city_counts[c] = city_counts.get(c, 0) + 1

    monthly_buckets: Dict[str, int] = {}
    for m in messages:
        bucket = resolve_time_partition(m.created_at)
        monthly_buckets[bucket] = monthly_buckets.get(bucket, 0) + 1
    for s in swipes:
        bucket = resolve_time_partition(s.created_at)
        monthly_buckets[bucket] = monthly_buckets.get(bucket, 0) + 1

    return {
        "strategy": "Hybrid List (City) + Range (Monthly) + Consistent Hash Routing",
        "city_partitions": [
            {**resolve_city_shard(city), "record_count": count}
            for city, count in city_counts.items()
        ],
        "time_partitions": [
            {"partition": part, "table": f"messages_swipes_{part}", "rows": rows}
            for part, rows in sorted(monthly_buckets.items())
        ],
        "postgres_ddl": POSTGRES_PARTITIONING_DDL,
    }
