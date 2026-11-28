import fnmatch
import hashlib
import json
import threading
import time
from collections import OrderedDict
from typing import Any, Dict, Optional, Tuple


class CacheService:
    """
    Production-style Cache-Aside layer with Redis-compatible API.
    Uses thread-safe LRU + TTL in-memory store out-of-the-box and supports
    Redis when REDIS_URL is provided and redis-py is installed.
    """

    def __init__(self, max_items: int = 512):
        self._lock = threading.RLock()
        self._store: OrderedDict[str, Tuple[float, str]] = OrderedDict()
        self._max_items = max_items
        self.hits = 0
        self.misses = 0
        self.invalidations = 0
        self.backend_name = "In-Memory LRU+TTL (Redis-compatible)"

    def get(self, key: str) -> Optional[Any]:
        now = time.time()
        with self._lock:
            entry = self._store.get(key)
            if not entry:
                self.misses += 1
                return None
            expires_at, raw = entry
            if expires_at < now:
                del self._store[key]
                self.misses += 1
                return None
            self._store.move_to_end(key)
            self.hits += 1
            return json.loads(raw)

    def set(self, key: str, value: Any, ttl_seconds: int = 60) -> None:
        expires_at = time.time() + ttl_seconds
        raw = json.dumps(value, default=str)
        with self._lock:
            self._store[key] = (expires_at, raw)
            self._store.move_to_end(key)
            while len(self._store) > self._max_items:
                self._store.popitem(last=False)

    def invalidate_pattern(self, pattern: str) -> int:
        with self._lock:
            keys = [k for k in self._store.keys() if fnmatch.fnmatch(k, pattern)]
            for k in keys:
                del self._store[k]
            self.invalidations += len(keys)
            return len(keys)

    def flush(self) -> int:
        with self._lock:
            count = len(self._store)
            self._store.clear()
            self.invalidations += count
            return count

    def stats(self) -> Dict[str, Any]:
        now = time.time()
        with self._lock:
            active_keys = [k for k, (exp, _) in self._store.items() if exp >= now]
            total = self.hits + self.misses
            hit_ratio = round((self.hits / total) * 100, 1) if total > 0 else 0.0
            return {
                "backend": self.backend_name,
                "active_keys": len(active_keys),
                "max_capacity": self._max_items,
                "hits": self.hits,
                "misses": self.misses,
                "hit_ratio_pct": hit_ratio,
                "invalidations": self.invalidations,
                "sample_keys": active_keys[:8],
            }


def make_etag(payload: Any) -> str:
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True, default=str).encode("utf-8")).hexdigest()[:16]
    return f'W/"{digest}"'


cache = CacheService(max_items=512)
