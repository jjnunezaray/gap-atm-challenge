# AI usage record

The original coding-challenge email explicitly permits AI assistance and requires the candidate to understand and explain the submitted code and tradeoffs.

## Assistance provided

- Clarified requirements and proposed explicit assumptions for unspecified behavior.
- Compared in-memory storage with SQLite and Minimal APIs with controllers.
- Drafted the .NET API, banking service, React UI, client adapter, tests, and documentation.
- Reviewed monetary precision, account validation, transfer atomicity, concurrency, and uncertain network outcomes.
- Prepared execution/verification commands and documentation.
- Executed the backend tests, TypeScript/production build, and Node client tests; checked configuration/script syntax and reviewed the running interface.
- Redesigned the frontend's visual identity at the candidate's request using CSS, system fonts, and inline SVGs, with no additional dependencies.

## Decisions and boundaries

- The candidate explicitly requested .NET 10, React/TypeScript as the preferred frontend, and local work before creating a repository.
- USD, initial zero balances, the two account names, the balance cap, and in-memory storage are documented implementation assumptions proposed by the assistant.
- The repository is public and owned by the personal GitHub account `jjnunezaray`, outside any organization. Source publication was explicitly authorized.
- No hiring-process message was sent.
- SDK, npm, build, and browser-test results must not be inferred from the generated source.
- Candidate review, final acceptance of assumptions, and the personal explanation exercise remain pending.

## Observed verification

The assistant executed the following checks with .NET SDK 10.0.404 and Node.js v24.23.0:

- .NET Release build and tests: **37 passed, 0 failed**, with a TRX result file.
- TypeScript checking and Vite production build: passed.
- Node client tests: **34 passed, 0 failed**. These use the real `money.ts` and `api.ts` modules; fetch is mocked for HTTP-client unit tests.
- A live browser review of deposits, withdrawals, transfers, history, an insufficient-funds rejection, reload behavior, keyboard focus, and desktop/mobile layouts.

The candidate executed the Playwright E2E scenario. The supplied screenshot shows **1 passed**, and the local `.last-run.json` confirms a passed run with no failed tests. The assistant reviewed that evidence rather than claiming to have executed that particular E2E run.

Personal acceptance of the documented assumptions and the explanation exercise remain the candidate's responsibility. Update the verification record when implementation changes require new checks.

After the visual redesign, the assistant reran the production build and the 34 client tests successfully. Initial browser attempts were blocked by host permissions. Once a workspace-local Chromium download became available, the assistant executed the existing E2E scenario successfully (**1 passed, exit code 0**) against manually managed fresh test servers. It also reviewed rendered desktop/mobile screenshots, exercised the three operations, checked keyboard focus and six viewport widths, and used a separate mocked fixture to check maximum-length monetary values at nine widths. The screenshots in `docs/screenshots/` show actual demo operations. See `VERIFICATION.md` for commands, environment workarounds, and scope.
