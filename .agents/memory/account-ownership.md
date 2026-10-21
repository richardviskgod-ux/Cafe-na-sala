---
name: Account ownership continuity
description: Why authentication reconnects must preserve the original local account ID.
---

Preserve the canonical local account ID when reconnecting an identity through a verified email. Never merge accounts based on an unverified email or rewrite business-record ownership simply to match a new provider subject.

**Why:** An existing account can have a stored local ID that differs from the subject returned by the identity provider. Replacing that local ID would make the account's existing business records inaccessible.

**How to apply:** Authentication repairs and provider migrations must retain existing ownership. If adding permanent identity mappings, point new subjects to the canonical account instead of moving or recreating its business data.

The Clerk session's email is not itself evidence that the email was verified. Check verification outside the request path before persisting legacy subject-to-account links.

**Why:** A migrated identity was observed with a verified matching email but a different local account ID. Assuming all migrated subjects equal local IDs would hide that account's existing business data; trusting email alone could link an unverified identity.

**How to apply:** Keep the legacy account ID and ownership unchanged. Use verified provider data to establish durable mappings during initialization or migration, then resolve requests through the local mapping without per-request identity-provider API calls.
