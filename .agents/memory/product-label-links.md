---
name: Product label links
description: Safety rationale for product-label QR destinations and internal barcode identity.
---

Printed product QR links must resolve the catalog serial in the same environment used to read the product, through authenticated access. Do not rewrite development links to a published host just to make them appear permanent.

**Why:** Development and production databases can contain different products with the same numeric IDs and therefore the same ID-derived catalog serial. Rewriting the host can open the wrong product. The user requested scan-ready cards following their Yuki reference, not a public disclosure of product cost and inventory.

**How to apply:** Derive the target from the current application origin and artifact base path; preserve the intended product across login and enforce existing account isolation. Print definitive labels from the published application. Barcode Code 128 represents the internal catalog serial, never an invented official GTIN/EAN or a replacement for physical-unit/manufacturer series.
