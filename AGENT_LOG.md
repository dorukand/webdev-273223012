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

### Implementation results

- Added and verified a new database migration.
- Implemented registration and cancellation with database locking.
- Added REST endpoints and authorization checks.
- Implemented frontend registration and cancellation.
- Added AI description generation with timeout and fallback.
- Added three authenticated MCP project tools.
- Implemented organizer event creation.
- Completed the architecture note and traceability table.
- Created eight separate implementation commits.

### Verification results

- Automated tests: 35/35 passed.
- Exercise 3 checker: 18/18 passed.
- Exercise 1 MCP checker: 12/12 passed.
- Manually verified registration, cancellation and event creation.
- Verified AI description fallback in the browser.

### Test failure verification

I temporarily disabled the event capacity check.
Two tests failed because the application allowed
registration for a full event.

Results before restoring the rule: 33 passed, 2 failed.
Results after restoring the rule: 35 passed, 0 failed.

### Manual API verification

- Unauthenticated registration: HTTP 401.
- Successful registration: HTTP 201.
- Duplicate registration: HTTP 409.
- Organizer cancelling a registration: HTTP 403.
- Unauthenticated cancellation: HTTP 401.
- Owner cancelling a registration: HTTP 204.

Ownership between two students was verified
through automated API tests.

### Problems encountered

- Gemini API authentication and quota problems.
- Some agent sessions stopped responding.
- Some session statistics could not be collected.
- Continued several implementation steps manually
  with ChatGPT guidance.

## What the agent did that I did not ask for

- The agent initially proposed a redundant database
  index. I removed it from the plan.
- The agent initially placed transaction handling
  in the service layer. This was moved to the data layer.
- The agent proposed converting database values in
  the tests. I corrected the database query instead.
- The agent proposed global model-client injection.
  I requested application-level injection instead.

### Known limitations

- The live AI provider was not tested.
- AI behavior was verified using fake clients
  and the deterministic fallback.
- The model suggestion authorization check remains
  in the HTTP layer.

  ### CI configuration fix

- GitHub Actions failed because DATABASE_URL was missing.
- I approved the CI configuration changes.
- Added an isolated PostgreSQL test database.
- Added migrations before tests and coverage.
- Preserved all existing coverage thresholds.
- No production credentials were exposed.
## Exercise 4 - Deployment and readiness

- Configured Docker, Neon PostgreSQL and Render.
- Implemented health checks and Google OAuth.
- Verified CI and coverage gates.
- Tested deployment, persistence and rollback.
- Tested the live model feature and simulated API failures.
- Checked UI states and accessibility.
- Reviewed changes with ChatGPT guidance.
- No unsupported deployment claims were identified.
- Some UI accessibility checks remain incomplete.
- Some agent session statistics were unavailable.

## Exercise 5 – Peer review

- Used Gemini CLI in read-only plan mode for two independent review sessions.
- Pass A focused on security vulnerabilities.
- Pass B focused on authorization, service boundaries, MCP, model integration and UI accessibility.
- Manually checked the reported findings against source code and project requirements.
- Identified two false positives and one uncertain finding.
- Manual review identified two additional issues involving service boundaries and time display.
- Tested local application health, error handling, unauthenticated requests, booking creation, cancellation and model fallback.
- Checked keyboard navigation, visible focus and narrow-window layout.
- Used ChatGPT for review guidance and documentation.
- No peer source files were intentionally modified.
- PostgreSQL initialization was unsuccessful, so runtime verification used SQLite.
- Two-account ownership testing and full automated test execution remain unverified.
- Full AI response exports were not saved successfully.

## Exercise 5 - Review fixes

- Used ChatGPT to review peer feedback and guide the fixes.
- Added regression tests before fixing R1 and R2.
- Fixed organizer authorization and AI data sharing disclosure.
- Recorded the MCP test coverage gap.
- Measured student buttons and updated UI documentation.
- Completed review replies and defence notes with ChatGPT guidance.
- Verified 70 passing tests, 100% service coverage and 85.61% overall line coverage.
- Exercise 5 checker passed 16/16 checks.
