import threading
import time
from collections import deque
from typing import Deque, Dict, List, Tuple


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window rate limiter (per client IP + route bucket)."""

    def __init__(self, limit: int = 120, window_seconds: int = 60):
        self.limit = limit
        self.window_seconds = window_seconds
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = {}
        self.total_allowed = 0
        self.total_blocked = 0

    def check(self, key: str) -> Tuple[bool, int, int]:
        now = time.time()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._buckets.setdefault(key, deque())
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.limit:
                self.total_blocked += 1
                reset_in = max(1, int(self.window_seconds - (now - q[0])))
                return False, 0, reset_in
            q.append(now)
            self.total_allowed += 1
            remaining = max(0, self.limit - len(q))
            return True, remaining, self.window_seconds


class MetricsCollector:
    """In-process observability collector for RPS, p50/p95 latency, and DB read/write splits."""

    def __init__(self):
        self._lock = threading.Lock()
        self.latencies_ms: Deque[float] = deque(maxlen=500)
        self.total_requests = 0
        self.error_requests = 0
        self.primary_writes = 0
        self.replica_reads = 0
        self.started_at = time.time()

    def record_request(self, duration_ms: float, status_code: int) -> None:
        with self._lock:
            self.total_requests += 1
            if status_code >= 500:
                self.error_requests += 1
            self.latencies_ms.append(round(duration_ms, 2))

    def record_db_op(self, role: str) -> None:
        with self._lock:
            if role == "primary":
                self.primary_writes += 1
            else:
                self.replica_reads += 1

    def snapshot(self) -> Dict[str, object]:
        with self._lock:
            samples: List[float] = sorted(self.latencies_ms)
            p50 = samples[len(samples) // 2] if samples else 0.0
            p95_idx = min(len(samples) - 1, int(len(samples) * 0.95)) if samples else 0
            p95 = samples[p95_idx] if samples else 0.0
            uptime_sec = max(1, int(time.time() - self.started_at))
            return {
                "uptime_seconds": uptime_sec,
                "total_requests": self.total_requests,
                "error_requests": self.error_requests,
                "p50_latency_ms": p50,
                "p95_latency_ms": p95,
                "primary_writes": self.primary_writes,
                "replica_reads": self.replica_reads,
            }


rate_limiter = SlidingWindowRateLimiter(limit=240, window_seconds=60)
metrics = MetricsCollector()
