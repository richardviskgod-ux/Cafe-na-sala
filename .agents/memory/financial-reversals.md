---
name: Financial reversals and historical data
description: Why legacy financial records must not be matched heuristically for reversal.
---

Do not infer historical sale/payment links from customer/product names or cash
descriptions. Block unsafe historical reversals for reconciliation instead.

**Why:** Earlier operations could partially commit, and names/descriptions are
editable and non-unique. Guessing which balance, stock or cash record to reverse
can corrupt unrelated business data. Reliable new records can be reversed using
their stable links without retroactively inventing links for old records.

**How to apply:** Preserve this safety policy in future cancellation and payment
changes. A historical reconciliation tool should require evidence and explicit
confirmation before linking or correcting records.
