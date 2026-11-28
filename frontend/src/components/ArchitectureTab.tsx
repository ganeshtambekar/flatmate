"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Cpu,
  Database,
  Zap,
  RefreshCw,
  Trash2,
  Activity,
  Layers,
  ShieldCheck,
  ArrowRight,
  Clock,
} from "lucide-react";
import { apiFetch, getLastTelemetry } from "@/lib/api";

interface SystemMetricsResponse {
  service: string;
  database_engine?: string;
  cache: {
    backend: string;
    active_keys: number;
    max_capacity: number;
    hits: number;
    misses: number;
    hit_ratio_pct: number;
    invalidations: number;
    sample_keys: string[];
  };
  rate_limiter: {
    policy: string;
    total_allowed: number;
    total_blocked: number;
  };
  telemetry: {
    uptime_seconds: number;
    total_requests: number;
    error_requests: number;
    p50_latency_ms: number;
    p95_latency_ms: number;
    primary_writes: number;
    replica_reads: number;
  };
  outbox: {
    total_events: number;
    recent_events: {
      id: number;
      event_type: string;
      aggregate_id: string;
      partition_key: string;
      status: string;
      created_at: string | null;
    }[];
  };
  architecture_layers: { layer: string; tech: string }[];
}

interface PartitionResponse {
  strategy: string;
  city_partitions: {
    city: string;
    shard_id: string;
    region: string;
    status: string;
    record_count: number;
  }[];
  time_partitions: {
    partition: string;
    table: string;
    rows: number;
  }[];
  postgres_ddl: string;
}

export default function ArchitectureTab() {
  const [metricsData, setMetricsData] = useState<SystemMetricsResponse | null>(null);
  const [partitions, setPartitions] = useState<PartitionResponse | null>(null);
  const [benchResult, setBenchResult] = useState<string>("");
  const [showDdl, setShowDdl] = useState(false);

  const load = useCallback(async () => {
    const [m, p] = await Promise.all([
      apiFetch<SystemMetricsResponse>("/api/system/metrics"),
      apiFetch<PartitionResponse>("/api/system/partitions"),
    ]);
    setMetricsData(m);
    setPartitions(p);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleFlushCache = async () => {
    await apiFetch("/api/system/cache/flush", { method: "POST" });
    setBenchResult("Cache flushed! Next read will incur a cache MISS and re-populate from Read Replica.");
    load();
  };

  const handleRunCacheBenchmark = async () => {
    await apiFetch("/api/system/cache/flush", { method: "POST" });
    await apiFetch("/api/listings?limit=6");
    const missInfo = getLastTelemetry();
    await apiFetch("/api/listings?limit=6");
    const hitInfo = getLastTelemetry();
    setBenchResult(
      `Call 1: X-Cache=${missInfo?.cacheStatus || "MISS"} (${missInfo?.processTimeMs || "?"} ms) → Call 2: X-Cache=${hitInfo?.cacheStatus || "HIT"} (${hitInfo?.processTimeMs || "?"} ms)`
    );
    load();
  };

  return (
    <div className="space-y-6">
      {/* Architecture Topology Header */}
      <div className="bg-zinc-900 text-white rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[#FF9C85] text-xs font-bold">
              <Cpu className="w-3.5 h-3.5" /> Production System Design & Scaling
            </span>
            <h2 className="text-xl font-extrabold mt-1.5">
              Distributed Request Path, Caching & DB Partitioning
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleRunCacheBenchmark}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E85D3F] text-white text-xs font-bold hover:bg-[#d24e31]"
            >
              <Zap className="w-3.5 h-3.5" /> Test Cache MISS → HIT
            </button>
            <button
              onClick={handleFlushCache}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/20"
            >
              <Trash2 className="w-3.5 h-3.5" /> Flush Cache
            </button>
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/20"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* Visual Pipeline */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
          {(metricsData?.architecture_layers || []).map((layer, idx) => (
            <div key={layer.layer} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 relative">
              <div className="text-[10px] font-bold uppercase text-[#FF9C85]">
                Tier {idx + 1} · {layer.layer}
              </div>
              <div className="text-zinc-200 mt-1 leading-snug font-medium">{layer.tech}</div>
              {idx < 4 && (
                <ArrowRight className="hidden sm:block w-4 h-4 text-zinc-500 absolute -right-3 top-1/2 -translate-y-1/2 z-10" />
              )}
            </div>
          ))}
        </div>

        {benchResult && (
          <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-mono text-emerald-200">
            {benchResult}
          </div>
        )}
      </div>

      {/* Telemetry Cards */}
      {metricsData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4">
            <div className="text-[11px] font-bold uppercase text-zinc-400 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#E85D3F]" /> Cache Hit Ratio
            </div>
            <div className="text-2xl font-black text-zinc-900 mt-1">
              {metricsData.cache.hit_ratio_pct}%
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              {metricsData.cache.hits} hits · {metricsData.cache.misses} misses · {metricsData.cache.active_keys} keys
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4">
            <div className="text-[11px] font-bold uppercase text-zinc-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" /> API Latency (p50 / p95)
            </div>
            <div className="text-2xl font-black text-zinc-900 mt-1">
              {metricsData.telemetry.p50_latency_ms} / {metricsData.telemetry.p95_latency_ms} ms
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              {metricsData.telemetry.total_requests} requests · {metricsData.telemetry.error_requests} 5xx errors
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4">
            <div className="text-[11px] font-bold uppercase text-zinc-400 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-emerald-600" /> Read / Write Split
            </div>
            <div className="text-2xl font-black text-zinc-900 mt-1">
              {metricsData.telemetry.replica_reads}R / {metricsData.telemetry.primary_writes}W
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              {metricsData.database_engine || "PostgreSQL"} · Replica reads offloaded
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-4">
            <div className="text-[11px] font-bold uppercase text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-violet-600" /> Rate Limiter
            </div>
            <div className="text-2xl font-black text-zinc-900 mt-1">
              {metricsData.rate_limiter.total_allowed} OK
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              {metricsData.rate_limiter.policy} · {metricsData.rate_limiter.total_blocked} blocked
            </div>
          </div>
        </div>
      )}

      {/* Database Partitioning & Outbox Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-stone-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#E85D3F]" /> Database Partitioning & City Shards
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">{partitions?.strategy}</p>
            </div>
            <button
              onClick={() => setShowDdl(!showDdl)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-bold text-zinc-700 hover:bg-stone-50"
            >
              {showDdl ? "Hide Postgres DDL" : "View Postgres DDL"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] uppercase text-zinc-400">
                  <th className="py-2">City List Partition</th>
                  <th className="py-2">Shard ID</th>
                  <th className="py-2">Region</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Rows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(partitions?.city_partitions || []).map((cp) => (
                  <tr key={cp.city}>
                    <td className="py-2.5 font-bold text-zinc-900">{cp.city}</td>
                    <td className="py-2.5 font-mono text-zinc-600">{cp.shard_id}</td>
                    <td className="py-2.5 font-mono text-zinc-500">{cp.region}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          cp.status === "ACTIVE_PILOT"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-stone-100 text-zinc-600"
                        }`}
                      >
                        {cp.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-bold text-zinc-900">{cp.record_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <div className="text-[11px] font-bold uppercase text-zinc-400 mb-2">
              Monthly Range Partitions (Swipes & Messages)
            </div>
            <div className="flex flex-wrap gap-2">
              {(partitions?.time_partitions || []).map((tp) => (
                <div
                  key={tp.partition}
                  className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs"
                >
                  <span className="font-mono font-bold text-zinc-800">{tp.table}</span>{" "}
                  <span className="text-zinc-500">({tp.rows} rows)</span>
                </div>
              ))}
            </div>
          </div>

          {showDdl && partitions?.postgres_ddl && (
            <pre className="p-4 rounded-2xl bg-zinc-900 text-emerald-300 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {partitions.postgres_ddl}
            </pre>
          )}
        </div>

        {/* Transactional Outbox Stream */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-stone-200 p-6 space-y-3">
          <h3 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#E85D3F]" /> Transactional Outbox Events (
            {metricsData?.outbox.total_events || 0})
          </h3>
          <p className="text-xs text-zinc-500">
            Domain events emitted atomically with DB commits for async notifications, search indexing, and analytics.
          </p>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {(metricsData?.outbox.recent_events || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-400 bg-stone-50 rounded-2xl">
                Swipe on a match, create a listing, or sign in via OAuth2 to emit Outbox events!
              </div>
            ) : (
              metricsData?.outbox.recent_events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-2xl border border-stone-100 bg-stone-50 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-mono font-bold text-zinc-900">{ev.event_type}</div>
                    <div className="text-[11px] text-zinc-500">
                      aggregate #{ev.aggregate_id} · {ev.partition_key}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    {ev.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
