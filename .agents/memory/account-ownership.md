---
name: Account ownership continuity
description: Why authentication reconnects must preserve the original local account ID.
---

Preserve the canonical local account ID when reconnecting an identity through a verified email. Never merge accounts based on an unverified email or rewrite business-record ownership simply to match a new provider subject.

**Why:** An existing account can have a stored local ID that differs from the subject returned by the identity provider. Replacing that local ID would make the account's existing business records inaccessible.

**How to apply:** Authentication repairs and provider migrations must retain existing ownership. If adding permanent identity mappings, point new subjects to the canonical account instead of moving or recreating its business data.
