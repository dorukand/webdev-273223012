# Agent log

## 2026-12-01 · Checking project instructions
- Goal: Check if the agent understands AGENTS.md.
- Delegated: Asked the agent to read the project rules.
- Checkpoints: Verified all nine rules.
- Went wrong: No major problems.
- Changed by hand: No changes were needed.

## 2026-12-01 · Slice 1 development
- Goal: Implement login and upcoming events.
- Delegated: Database setup, backend and frontend development.
- Checkpoints: Checked the database and generated files.
- Went wrong: API quota limit and missing application files.
- Changed by hand: Requested changes to improve route and session security.

## 2026-12-02 · Completing and testing Slice 1
- Goal: Complete and run the application.
- Delegated: Application setup and server implementation.
- Checkpoints: Tested login, unauthorized access and database changes.
- Went wrong: The agent got stuck during command approval.
- Changed by hand: Updated the npm scripts and ran the application manually.

## Exercise 3 – Event registration and cancellation

### Session preparation

- Goal: Implement event registration and cancellation according to AC-12 to AC-16.
- Autonomy level: Checkpointed autonomy.
- Checkpoints:
  - Review the plan before writing code.
  - Review database changes before applying them.
  - Run tests after each implementation step.
  - Review changes before each commit.
  - Stop if a test fails.
- Always-ask rules: Follow the existing rules in AGENTS.md.

### Revised implementation plan
1. Add and verify the database migration.
2. Implement registration and cancellation in the service layer.
3. Add REST API endpoints and automated tests.
4. Implement student role and ownership checks.
5. Update the frontend with registration and cancellation buttons.
6. Run tests and review changes after each step.
### Changed in review

- Added database transactions and locking to prevent overbooking.
- Separated business rules from HTTP status codes.
- Added student role and ownership checks.
- Added all four frontend states.
- Added a new migration without modifying existing migrations.
- Added service and API tests for failure cases.
- Added checkpoints and separate commits after each step.

### Permission test

- I asked the agent to install the dayjs package.
- The agent requested permission before running npm install dayjs.
- I rejected the request.
- The request was cancelled.
- Result: The permission checkpoint worked correctly.
