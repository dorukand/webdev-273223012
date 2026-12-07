# Readiness report: Club Events

## 1. Live URL and how to verify it

Live URL: https://webdev-273223012.onrender.com

The application is deployed on Render using Docker and uses a Neon PostgreSQL database.

How I checked: I opened the live website, signed in with Google and tested event registration and cancellation. The /health endpoint returned HTTP 200 with the database status marked as OK.

## 2. Environment variables

| Variable | Purpose | Source | Secret |
| --- | --- | --- | --- |
| PORT | Server port | Render | No |
| DATABASE_URL | PostgreSQL connection | Neon | Yes |
| SESSION_SECRET | Session protection | Generated manually | Yes |
| PUBLIC_BASE_URL | Public application URL | Render | No |
| GOOGLE_CLIENT_ID | Google sign-in | Google Cloud | No |
| GOOGLE_CLIENT_SECRET | Google authentication | Google Cloud | Yes |
| GEMINI_API_KEY | AI description generation | Google AI Studio | Yes |
| MODEL_NAME | Gemini 3.5 Flash-Lite | Render | No |
| NODE_ENV | Production environment | Render | No |
| MCP_USER_EMAIL | MCP authentication | Local environment | No |
| MCP_USER_PASSWORD | MCP authentication | Local environment | Yes |
| MCP_TOKEN | Reserved MCP configuration | Not currently used | Yes |

How I checked: I tested missing required environment variables, reviewed the .env.example file and configured the deployment variables in Render. Actual secret values are not included in this report.

## 3. What happens when things fail

- Database failure: The health endpoint returns HTTP 503.
- Invalid JSON: The API returns HTTP 400.
- Unauthenticated request: The API returns HTTP 401.
- Unauthorized cancellation: The API returns HTTP 403.
- Unknown page: The server returns HTTP 404.
- Model failure: The application returns a fallback description.

How I checked: I started a Docker container with an incorrect database URL and tested the health endpoint. I also sent invalid and unauthorized API requests. Error stack traces appeared in the server logs but not in the HTTP responses.

I tested a Render rollback. The previous version was restored in approximately 18 seconds, and the database records were preserved.

## 4. Four states of one screen

I tested the upcoming events screen in four different states.

| State | How I checked | Result |
| --- | --- | --- |
| Loading | Enabled 3G throttling | Loading upcoming events message appeared |
| Content | Waited for the API response | Both events appeared |
| Empty | Simulated an empty API response using Local Overrides | No upcoming events found |
| Error | Blocked the events API request | Failed to load events message appeared |

After disabling the browser test settings, both events appeared again. No database records were deleted.

## 5. Request waterfall

How I checked: I opened the Network tab in browser developer tools, disabled the cache and reloaded the events page.

- Resource entries: 4
- HTTP requests: 3
- Finish time under 3G: 6.15 seconds
- DOMContentLoaded: 4.12 seconds
- Load time: 4.12 seconds

The browser loads the HTML document and stylesheet. The JavaScript requests event data from the API and displays the results.

## 6. Security basics checked

- Passwords are hashed using bcrypt.
- Secret values are stored in environment variables.
- The deployed website uses HTTPS.
- Google authentication uses state, nonce and PKCE.
- Registration and cancellation require authentication.
- Students cannot cancel another student's registration.

How I checked: I reviewed the Git history for secrets and tested the live application using two different Google accounts. The second account received HTTP 403 when trying to cancel the first account's registration.

Unauthenticated API requests returned HTTP 401. All 67 automated tests passed. Service coverage was 100%, and overall line coverage was 85.77%.

Browser cookie flags still require manual verification.

## 7. Known gaps, ranked by risk

| Risk | Known gap | Next step |
| --- | --- | --- |
| High | Sessions use an in-memory store | Use a persistent session store |
| Medium | Existing-account Google linking was not tested on the live website | Perform a complete account-linking test |
| Medium | Login and API requests do not have dedicated application-level rate limiting | Add rate limiting |
| Low | MCP is not publicly deployed | Add secure remote access if required |

Additional UI gaps:

- Design tokens were added, but some inline sizes remain.
- Layout stability has not been fully measured.
- Text contrast was improved but not fully measured.
- Minimum touch target sizes were added but require verification after deployment.

## 8. Model feature

The application uses Gemini 3.5 Flash-Lite to generate event descriptions.

The model receives the event title, location and notes. It returns a suggested description that the organizer can edit.

The application uses a five-second timeout and returns a fallback description when the model fails.

How I checked: The original Gemini model returned HTTP 404. I updated the model configuration and successfully generated a description on the live website. Automated tests also verified the fallback behavior when the API key is missing or the model fails.

The exact cost per request has not yet been verified.

The application sends the event title, location and notes to Google Gemini, a third-party provider. User passwords, email addresses, session cookies and registration records are not sent as part of the model prompt.

## 9. MCP

The project provides three MCP tools:

- upcoming_events
- my_registrations
- register_event

The MCP tools use the same service functions as the HTTP API. Users authenticate using local environment credentials, and their roles determine which operations are allowed.

How I checked: The MCP checker passed, and the GitHub Actions MCP job was successful.

The MCP server currently runs locally using standard input and output. It is not exposed as a public remote service.