# Club Events


## Project option
Club events.


## Goals
- Students can sign in, browse upcoming club events, and register for events with available places.
- Club organizers can create and manage events and view registered participants.

## Non-goals
- No online payments: all club events will be free.
- No email or push notifications: users will check the website.
- No separate mobile application: the project will only have a web interface.

## Constraints
- The application will use Node.js with Express, PostgreSQL, and plain HTML, CSS, and JavaScript.
- User passwords must be securely hashed and never stored as plain text.
- The application must use a relational database with at least three entities.

## The model feature
<!-- Which model, which modality, and what it does for a user.
     Name three things or the check fails: the input it receives, the output it produces,
     and what happens when the model is slow, rate-limited or wrong. -->
- Model: Gemini 3.5 Flash-Lite.
- Input: The event title, location and short notes provided by the organizer.
- Output: A suggested event description that the organizer can review and edit.
- When it fails: If the model is unavailable, slow or returns an invalid response, the application returns a fallback description that the organizer can edit manually.

## Auth
<!-- Local sign-in plus at least one provider. Say how an account signing in both ways stays one account. -->
- Local: Users sign in with their email and password. Passwords are securely hashed using bcrypt.
- Provider: Users can sign in with Google using OAuth 2.0.
- Linking: Users can link their verified Google account to their existing account after confirming their identity. Both sign-in methods use the same user record.

## MCP tools
<!-- At least three tools your own MCP server exposes over this project's data.
     Each tool calls the same service functions the HTTP API calls, so the same rules apply.
     A description shorter than 20 characters is not a description. -->
| Tool | What it does | Who may call it |
| --- | --- | --- |
| upcoming_events | Lists upcoming club events and their available places. | Signed-in users |
| my_registrations | Lists all events the current student has registered for. | Signed-in students |
| register_event | Registers a student for an event if places are available. | Signed-in students |

## UI
- Stack: Plain HTML, CSS and JavaScript.
- Screen 1: Login page for students and organizers.
- Screen 2: Upcoming events list with event details and available places.
- Screen 3: Event details page with registration and cancellation buttons.
- Screen 4: Organizer dashboard for creating and managing events.
- Each screen handles loading, empty, error and success states.
- The UI checklist is in docs/UI.md.

## Architecture
<!-- Exercise 3. One request traced through every layer, naming the file for each one,
     plus one place where your own code does not match this layering. -->
### Registration request flow

1. The student clicks Register in src/views/events.html.
2. The frontend sends a POST request to
   /api/events/:id/registrations.
3. src/routes/eventRoutes.js checks authentication
   and calls registerForEvent.
4. src/services/eventService.js checks the student role,
   duplicate registration and available capacity.
5. src/data/events.js uses a database transaction
   and locks the event row before inserting the registration.
6. src/db/db.js provides the PostgreSQL connection.
7. The API returns HTTP 201 and the registration data.
8. The frontend shows a confirmation message
   and refreshes the available places.

### MCP integration

The register_event tool in mcp-server/server.js
calls the same registerForEvent service function.
This means the REST API and MCP use the same
business rules.

### Architecture limitation

The model suggestion route checks the organizer role
directly in the HTTP layer instead of the service layer.
This could be moved into the service layer in the future
to make authorization more consistent.

### Screen rendering and data loading

| Screen | Rendering | Reason | Waiting and evidence |
| --- | --- | --- | --- |
| Login | Browser-rendered HTML | Simple sign-in form | Waits for authentication response. |
| Upcoming events | Browser-side rendering | Event data is loaded through the API | Loading, content, empty and error states were tested. |
| Event details and registration | Browser-side rendering | Registration buttons and capacity update dynamically | Registration and cancellation were verified on the live website. |
| Organizer dashboard | Browser-side rendering | Event creation and AI suggestions use API requests | Waits for event creation and model responses. |

The event details and organizer dashboard are integrated into the events page rather than separate pages.

With cache disabled and no throttling, DevTools showed four resource entries and a finish time of 290 ms. Under 3G throttling, the finish time was 6.15 seconds.

The HTML document loads first, followed by the stylesheet and the event API request. The empty state was simulated using Local Overrides, and the error state was tested by blocking the event API request.

## Acceptance criteria
<!-- Every criterion carries an id. A test proves it by naming that id in its title, for example
     test('AC-3 a booking that overlaps another is refused with 409', ...).
     Say who acts, what they see, and what must be true in the database. -->
- [AC-1] A signed-in student sees upcoming events with their title, date and location.
- [AC-2] A student who registers for an available event sees a confirmation message.
- [AC-3] A student who tries to register for a full event receives an error and no registration is created.
- [AC-4] A student who cancels a registration sees one more available place for that event.
- [AC-5] An organizer can create an event and see it in the events list.
- [AC-6] A student who tries to create an event receives HTTP 403.
- [AC-7] A student who registers twice for the same event receives HTTP 409.
- [AC-8] A student who enters an incorrect password sees an error and remains on the login page.


### Slice 1: sign-in and upcoming events list

- [AC-9] A visitor who opens /events without signing in is redirected to /login.
- [AC-10] A student who signs in with a seeded account sees the seeded upcoming events.
- [AC-11] When an event is deleted from the database, it disappears from the events list after reloading the page.
### Slice 2: Event registration and cancellation

- [AC-12] A signed-in student can register for an available event and receives HTTP 201.
- [AC-13] A student who tries to register for a full event receives HTTP 409 and no registration is created.
- [AC-14] A student can cancel their own registration and receives HTTP 204.
- [AC-15] A student who tries to cancel another student's registration receives HTTP 403.
- [AC-16] A visitor who tries to register or cancel without signing in receives HTTP 401.

## Traceability
| Criterion | Test |
| --- | --- |
| AC-1 | Student sees upcoming event title, date and location |
| AC-2 | Successful registration response with 201 |
| AC-3 | Full event returns 409 and leaves data unchanged |
| AC-4 | API tracks available places after registration and cancellation |
| AC-5 | Organizer creates an event and sees it in the events list |
| AC-6 | Student cannot create an event and receives 403 |
| AC-7 | Duplicate registration returns 409 |
| AC-8 | Incorrect password is rejected |
| AC-9 | Visitor opening events is redirected to login |
| AC-10 | Seeded student sees seeded upcoming events |
| AC-11 | Deleted event disappears from events list |
| AC-12 | Successful registration response with 201 |
| AC-13 | Full event returns 409 and leaves data unchanged |
| AC-14 | Student cancels own registration and receives 204 |
| AC-15 | Cancelling another student's registration returns 403 |
| AC-16 | Unauthenticated registration and cancellation return 401 |

## Spec vs result

- AC9: Passed. Unauthenticated users are redirected to the login page.
- AC10: Passed. The student can log in and view the upcoming events.
- AC11: Passed. After deleting an event from the database, it disappeared from the events page.

All three acceptance criteria for Slice 1 were met.

During development, the event page was moved to a protected route to prevent unauthorized access. The session secret was also moved to an environment variable.

No acceptance criteria were missed or reinterpreted.