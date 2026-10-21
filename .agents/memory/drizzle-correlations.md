---
name: Drizzle correlated projections
description: Qualification hazard in nested SQL embedded in a single-table Drizzle selection.
---

When embedding correlated SQL subqueries inside a single-table Drizzle projection, explicitly preserve the outer table qualifier or use an unambiguous join. Do not assume interpolating a model column retains its table qualification.

**Why:** The query builder stripped qualifiers inside nested SQL and bound an intended outer identifier to the inner row. Queries remained valid but returned incorrect related-record counts and tracking flags.

**How to apply:** Check generated SQL and test multiple entities with different related-row counts and statuses. If a constant raw qualifier is necessary, keep it static; never interpolate user-provided identifiers into raw SQL.
