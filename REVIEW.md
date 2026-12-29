# Peer Review – University Lab Booking

Repository: https://github.com/kaannguzel/webdev-273223013-
Reviewed commit: 6cca1b0
Reviewer: 273223012


## Review findings

| ID | Title | Severity | Location | Source | Verdict | Evidence |
|---|---|---|---|---|---|---|
| R1 | Test-only error endpoint | Low | src/server.js:282–300 | Pass A | False Positive | The endpoint is restricted to test mode, where normal server startup is disabled. |
| R2 | Staff cancellation restriction | Low | src/services/bookings.js:68–82 | Pass B | False Positive | SPEC.md requires ownership checks and does not require staff to cancel student bookings. |
| R3 | MCP session configuration | Low | mcp-server/server.js:28–29 | Pass B | Unsure | Session validation and student role checks exist. Shared-process risks were not reproduced. |
| R4 | HTTP status codes in services | Low | src/services/bookings.js | Manual | Confirmed | Services contain HTTP status codes, contrary to AGENTS.md:31–32. |
| R5 | Inconsistent time display | Low | My bookings UI | Manual | Confirmed | The booking form displays local time, but the booking list displays raw UTC timestamps. |

## Manual verification

- Health endpoint returned 200 with a connected SQLite database.
- Unknown page returned 404 without internal error details.
- Unauthenticated booking request returned 401.
- Invalid JSON returned 400 with a clear error message.
- Login form keyboard navigation and visible focus worked.
- Login controls remained visible in a narrow browser window.
- Booking creation and own-booking cancellation worked.
- Non-owner cancellation tests exist in test/slice2.test.js, but were not executed during this review.
- MCP validates sessions, checks student roles and uses the authenticated user ID. No direct SQL was found in the inspected MCP server file.
- Model fallback worked without an API key. The inspected model request contains booking times and workstation IDs, and the UI explains this data sharing.

## Precision per pass

Pass A: Gemini CLI, security-focused review.

- Confirmed: 0
- False positives: 1
- Unsure: 0
- Precision: 0/1 = 0%

Pass B: Independent Gemini CLI review.

- Confirmed: 0
- False positives: 1
- Unsure: 1
- Precision: 0/1 = 0%

There were no overlapping findings between the two passes. Unsure findings are excluded from the precision calculation.

## Confirmed issues no agent found

- R4: HTTP status codes in the service layer.
- R5: Inconsistent local and UTC time display.

## Review limitations

The local application was tested using SQLite because PostgreSQL initialization was unsuccessful. Two-account ownership testing, full automated test execution and complete accessibility verification were not performed.

## Replies to the review of my project

- R1: Fixed in d3bec79. Organizer authorization is now enforced in the service layer. Regression test: edc90ab.
- R2: Fixed in 4072d45. Added a third-party data sharing disclosure to the AI suggestion form. Regression test: 17f66ee.
- R3: Acknowledged as a test coverage gap. The MCP server authenticates users and calls shared services, but complete automated MCP authorization coverage was not verified. No authorization defect was reproduced.
- R4: Addressed in b8d376d. Student button measurements were recorded in docs/UI.md. All three measured buttons met the 44 x 44 CSS pixel requirement. No application code change was necessary.