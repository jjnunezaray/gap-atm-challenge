# Requirement review and personal explanation guide

The implementation has been reviewed against the requirements below. Commands, actors, observed results, and verification limits are recorded in `VERIFICATION.md`.

## Comparison with the original challenge

The original "Coding Challenge - GAP" email dated December 4, 2026 was read during this review. Its requested scope matches the implemented application:

| Item in the original brief | Status |
| --- | --- |
| Web interface with deposits, withdrawals, and transfers between two accounts | Implemented and exercised through the UI. |
| Account balances and transaction history | Implemented; committed changes and rejected operations checked. |
| Single user, no authentication | Implemented as requested. |
| .NET/C# backend | .NET 10 API builds and passes backend tests. |
| Choice of frontend technology | React/TypeScript; type check and production build pass. |
| Choice of in-memory or persistent storage | In-memory store selected; reset and concurrency limitations documented. |
| Code organization, separation of concerns, error handling, readability, and tradeoffs | Reviewed in source and documented in the README. These are qualitative evaluation criteria, not a guarantee of evaluator approval. |
| AI allowed, with personal understanding of the submitted code | AI use disclosed; personal explanation practice remains pending. |
| Maximum 2–4 hours of work | Scope kept focused; no measured work duration is claimed. |
| GitHub repository with setup instructions in README | Public personal repository `jjnunezaray/gap-atm-challenge`, including source, tests, and README setup commands. |

USD, zero initial balances, account names, the balance cap, monetary input rules, and the specific history representation are implementation choices rather than additional requirements from the email.

## Requirement mapping

| Requirement | Implementation | Verification |
| --- | --- | --- |
| .NET/C# backend | `Atm.Api` targets .NET 10. | Release build and 37 backend tests passed. |
| One user, no authentication | One bank singleton; no authentication flow. | Source inspected; live app opens without sign-in. |
| Two accounts | Fixed Checking and Savings accounts, initially zero. | Backend initial-state test passed; observed in live app. |
| Deposit | Amount and account validation; destination cap check. | Backend/HTTP tests passed; live deposit confirmed. |
| Withdrawal | Rejects insufficient funds; accepts the full balance. | Backend/HTTP tests passed; live withdrawal and rejection confirmed. |
| Transfer | Validates both IDs, different accounts, funds, and destination cap; commits once. | Atomicity/concurrency tests passed; live transfer confirmed. |
| Balances and history | Consistent GET snapshot and complete mutation responses. | HTTP tests and recorded E2E passed; live balances/history inspected. |
| Monetary precision | Backend decimal; string JSON contract; no frontend money arithmetic. | Decimal business tests and client amount/format tests passed. |
| Errors | Problem Details mapping and user-visible feedback. | HTTP/client tests passed; live insufficient-funds feedback checked. |
| Concurrency | One private lock and prepared next-state assignment. | Concurrent withdrawal/transfer tests passed. |
| UI workflow | React forms, loading state, disabled submissions, feedback, refresh, history. | TypeScript/build passed; candidate E2E passed; desktop/mobile review completed. |
| Setup and README | Prerequisites, execution/test commands, assumptions, decisions, and limitations included. | Backend/frontend started successfully; lockfile included. |
| AI disclosure | `AI_USAGE.md` records assistance and verification limits. | Documentation included; candidate review pending. |
| Repository delivery | Public personal repository `jjnunezaray/gap-atm-challenge`. | Source, tests, and README included; submission email not sent. |

## Explain these decisions in your own words

1. Why is C# `decimal` appropriate here? What would change if the model used integer cents?
2. Why are amounts strings in JSON, and why does React avoid calculating balances?
3. What concrete race occurs when two withdrawals validate the same starting balance without synchronization?
4. Why does a lock alone fail to guarantee rollback if the destination credit fails? Where does this implementation publish the new state?
5. Why must history and balances change together? How can the ledger reconstruct account balances from a zero start?
6. Why does a transfer use one record with two accounts instead of two unrelated records?
7. What happens to data after an API restart, and why does a second server instance break this storage model?
8. Why do insufficient funds return 409 here, and invalid input return 400?
9. What does a lost HTTP response tell the client about whether a deposit committed? Why is an automatic retry unsafe?
10. What evidence would justify adding a database, repository interface, idempotency keys, or paginated history?

For interactive practice, answer one question at a time and discuss the code that supports the answer. Do not memorize claims about unexecuted tests.

## Manual acceptance walkthrough

Start a fresh API and open the frontend:

1. Confirm two zero balances and an empty history.
2. Deposit 100.00 into Checking: expect 100.00 / 0.00 and one record.
3. Withdraw 25.00 from Checking: expect 75.00 / 0.00 and two records.
4. Transfer 30.00 from Checking to Savings: expect 45.00 / 30.00 and three records.
5. Attempt to withdraw 46.00 from Checking: expect an insufficient-funds error and unchanged state.
6. Try zero, a negative amount, and three decimal places: expect rejection.
7. Try a same-account transfer: expect rejection.
8. Reload the page: state must remain until the API restarts.
9. Inspect the layout at desktop size and around 390px width, including focus and error messages.
10. Restart the API and refresh: expect zero balances and an empty history.

The automated E2E test additionally simulates a committed deposit whose response is lost. This is distinct from a request that never reached the server.
