---
name: OpenAPI module boundaries
description: A generator limitation affecting modular API contracts.
---

Keep parameterized path definitions in the root OpenAPI contract; externalize component schemas rather than Path Items with the current generator.

**Why:** External Path Item references containing route parameters failed both validation and resolution during generation. Inlined paths referencing external component schemas generated successfully. This is a toolchain limitation, not a general OpenAPI restriction.

**How to apply:** When splitting contracts, preserve a single authoritative path definition and regenerate clients and validators together. Reassess the limitation if the generator is upgraded rather than assuming all external references are unsupported.

For Orval's Zod client, generated schemas import the package root (`zod`) regardless of `override.zod.version`; the version option selects schema-generation behavior, not the module path. Keep handwritten runtime schemas on that same package-root import and explicitly allow only the known external schema document in parser options.

**Why:** Importing both the root and `zod/v4` entry points caused the bundled API server to load incompatible Zod module instances, while code generation rejected external schema documents unless explicitly allowlisted.

**How to apply:** When changing the Zod generator or runtime import path, confirm generated and handwritten schemas resolve through one entry point, then rebuild and start the API bundle.
