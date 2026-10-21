---
name: Preview process continuity
description: Runtime duplication can make a healthy-looking workflow serve a stale interface.
---

After merged startup changes, confirm that the managed web process actually owns the routed port, not merely that Vite reports ready.

**Why:** An older web process survived a workflow restart while the new process silently selected another port. The preview continued reaching the older process, alongside an API that had stopped.

**How to apply:** For a blank preview after startup/auth changes, inspect process ownership and routing before repeating restarts. Remove only a positively identified stale duplicate; do not broadly kill other services.
