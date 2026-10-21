---
name: OpenAPI module boundaries
description: A generator limitation affecting modular API contracts.
---

Keep parameterized path definitions in the root OpenAPI contract; externalize component schemas rather than Path Items with the current generator.

**Why:** External Path Item references containing route parameters failed both validation and resolution during generation. Inlined paths referencing external component schemas generated successfully. This is a toolchain limitation, not a general OpenAPI restriction.

**How to apply:** When splitting contracts, preserve a single authoritative path definition and regenerate clients and validators together. Reassess the limitation if the generator is upgraded rather than assuming all external references are unsupported.
