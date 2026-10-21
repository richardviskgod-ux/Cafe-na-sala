# Financial operation rules

- Sale stock changes, customer purchase totals, sale, cash entry, points and audit
  commit in one PostgreSQL transaction. A conditional stock decrement rejects
  insufficient stock. Name-based requests reject ambiguous product/client names.
- `POST /sales` accepts an optional `requestId` (1–100 characters). An identical
  retry returns the original sale with HTTP 200; the first request returns 201.
  Reusing the key with different input, or retrying a cancelled sale, returns 409.
  Calls without a key are independent sales. Sales and PDV screens send keys and
  retain them on failed requests. Quick sales use `Idempotency-Key`.
- Deleting a new sale means cancelling it: retain its record for audit and
  idempotency, remove it from active sales and diagnostics, restore the exact
  product/client by saved IDs, and append an opposite cash entry. Already paid
  customer amounts are not changed; a resulting credit balance is preserved.
  Repeated cancellations do nothing. Missing original product/client/cash links
  produce 409 and roll back all adjustments.
- Bill pay/unpay transitions lock the bill and commit the state and cash together.
  Paying an already paid bill preserves its original timestamp and cash entry.
  Unpaying appends one opposite cash entry, and repeated unpayments do nothing.
  Paying again after an explicit unpayment is a new payment cycle.
- Paid bills must first be unpaid before deletion (409 otherwise).
- Managed cash entries and their reversals cannot be removed directly through the
  cashflow endpoint. Use the original sale or bill operation.
- Historical records are not linked by descriptions or names: these are editable
  and non-unique, and older operations could be partially committed. Existing paid
  bills remain idempotent. Cancelling an old sale or unpaying an old bill without
  reliable links returns 409 and requires reconciliation rather than guessing.
- Idempotency applies to the server-side operation. It does not charge/refund a
  payment provider. A multi-item PDV basket still sends one sale per line; this
  change does not make the whole basket a single transaction.

## Verification

Run `pnpm --filter @workspace/api-server run test:financial` after applying the
development schema (`pnpm --filter @workspace/db run push`). The tests create
empty tables in a random isolated PostgreSQL schema, use private sequences and
connections scoped to that schema, and drop the schema afterward. They never copy
or modify existing customer rows. Trigger-induced failures exercise rollback
after stock/balance changes and after cash/points changes. Concurrent requests
exercise last-unit stock, sale retries, repeated cancellations and bill cycles.
