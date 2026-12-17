---
name: Preview process continuity
description: Runtime duplication can make a healthy-looking workflow serve a stale interface.
---

After merged startup or dependency changes, confirm that the managed web process actually owns the routed port, not merely that Vite reports ready. An old process can continue loading a removed pnpm virtual-store version after a dependency update, while blocking the new server from binding the preview port.

**Why:** An older web process survived a workflow restart while the new process silently selected another port. After a package update, the old process can also fail module resolution against deleted package paths. The preview may still display its stale runtime-error overlay until that exact process stops.

**How to apply:** For a blank preview or missing-module error after a merge, inspect process ownership and package paths before repeating restarts. Stop only the positively identified stale web process, then restart its managed workflow. Keep the post-merge timeout long enough for the database schema pull to finish, and verify the routed preview after reconciliation.
