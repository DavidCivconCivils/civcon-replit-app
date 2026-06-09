---
name: Cloud Run promote retry after crash loop
description: After consecutive bad deploys (crash-looping), Cloud Run may reject 1-2 healthy builds before settling.
---

## Rule
If a deployment build succeeds (build phase ✅) but fails at "Creating Autoscale service" with no further log output, and the PREVIOUS deployment was crash-looping, this is Cloud Run slot contention — not a code bug. Retry the same publish; it typically succeeds on the 2nd or 3rd attempt.

**Why:** Cloud Run needs time to drain the previous unhealthy revision before it can promote a new one. The health check probe times out because the slot isn't clean yet.

**How to apply:** Before hunting for code bugs, check: did the most recent successful build produce a smaller bundle than the failing ones? If sizes match and the only difference is timing, it's slot contention. Just re-publish.
