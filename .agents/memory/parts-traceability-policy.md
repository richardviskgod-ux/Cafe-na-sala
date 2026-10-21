---
name: Automotive traceability rules
description: Business and safety decisions for Yuki Tecnologia parts tracking.
---

The product includes automotive parts traceability: installations must retain the service order, vehicle, plate, VIN/chassis, customer, technician and date. GTIN/EAN identifies the commercial product, never an individual unit's serial number.

**Why:** The user explicitly requested individual, lot and serial tracking with installation/removal/return/warranty/replacement history.

**How to apply:** Preserve original installation context in historical events even after a unit returns to stock or related names change. Do not silently delete or rewrite history.

Tracked pieces require unit-aware movements. Generic product stock edits and unqualified POS deductions are intentionally restricted once a product is enrolled in traceability.

**Why:** Otherwise generic operations could bypass lot/unit blocks, expiry checks, duplicate-series protection and the installation audit.

**How to apply:** Future POS or purchasing integrations must select the affected units and update stock and immutable history atomically, rather than removing the guards. Identifying existing stock must not add it again or invent a purchase document.

Shared traceability roles apply only to the explicitly shared traceability workspace; they do not grant access to the owner's other business modules.

**Why:** Existing accounts own isolated business data; sharing operational tracking must not accidentally expose unrelated financial data.

**How to apply:** Check membership and role on the server for every workspace operation and require privileged, reasoned release of blocks.

Inmetro registration is declared evidence, not automatic official certification. Recall checks must not be presented as performed without a functioning official/authorized integration.

**Why:** The user requested certification when legally applicable and recall consultation only where an official or authorized service is available.

**How to apply:** Preserve explicit unavailable/not-verified states. Never fabricate certification, official identifiers, or recall clearance.
