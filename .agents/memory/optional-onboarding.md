---
name: Optional Aurora onboarding
description: Keep business screens usable when the introductory AI conversation is unavailable.
---

Aurora's introduction must remain optional from its first screen, including while a response is pending. Closing it should persist for that local account.

**Why:** The original introduction required several chat messages before permitting access. A delayed AI response left the overlay blocking products, checkout, and the dashboard.

**How to apply:** Do not reintroduce a message-count or AI-availability gate for business access. Keep dismissal available during loading, bound network waits, and cancel the pending introductory request on dismissal.
