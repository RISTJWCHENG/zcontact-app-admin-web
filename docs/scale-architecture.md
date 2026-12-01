# Dashboard architecture for large-scale operations

Target: a global chat service with 10 million or more registered accounts. Capacity remains unverified until peak concurrent sessions, message rates, fan-out, and latency are measured.

| Area | Production design |
| --- | --- |
| User, group, community and channel lists | Permission-scoped server-side filtering and cursor pagination with a stable sort key and record ID tie-breaker. Limit page size and return only fields the operator needs. |
| Canister and shard health | Read pre-aggregated snapshots with timestamps and per-shard errors. Refresh in bounded batches. Show stale and unavailable states in the UI. |
| Archive and quota visibility | Keep per-shard and per-scope summaries. Fetch detailed records only on demand. Treat missing data as unavailable. |
| Moderation and changes | Recheck actor and scope on each mutation. Use request IDs and idempotent downstream operations. Store requested, applied and failed outcomes so a retry does not repeat a completed operation. |
| App presets | Use versioned, validated updates and a separate read path for public settings. Keep administrative fields out of public responses. |
| Audit | Store actor, scope, request ID, result and timestamps. Support cursor-based read and an explicit retention policy. The current backend prototype retains 500 records. |
| Data access | Display operational metadata by default. Keep access to private content and sensitive personal fields governed by explicit roles and applicable product privacy guarantees. |

## Scale checks before production

1. Measure peak active sessions, accepted messages per second, busiest-community fan-out, admin reads per second, and data growth.
2. Load-test burst traffic and skewed workloads. Track delivery p95/p99, queue depth, retries, shard saturation, and cycles consumption.
3. Exercise an unavailable shard, delayed downstream outcomes, duplicate operations, index lag, and canister upgrades. Verify chat remains available while the dashboard is under load.
4. Verify unauthorized users and operators from other communities cannot list, search, or mutate scoped records. Validate audit outcomes against the authoritative business state.

The current English preview performs filtering, sorting and pagination over demo data in memory. The Motoko backend prototype supports preset updates and role/audit handling. Live business integration and load testing remain pending.
