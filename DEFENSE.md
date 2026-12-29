# Defence notes

## What it does

Students can view events, register for them, and cancel their registrations. Organizers can create new events.

## The three files I will open

1. `src/services/eventService.js`, because it contains the business rules.
2. `src/routes/eventRoutes.js`, because it connects HTTP requests to the service layer.
3. `src/services/modelClient.js`, because it handles AI suggestions and fallback responses.

## Decisions I can defend

- Stack: I used Node.js, Express and PostgreSQL because they are easy to use. I used HTML, CSS and JavaScript to keep the project simple.
- Where the rules live: I keep the rules in the service layer to keep the code organized.
- Authentication and authorization: I use login and user roles to protect the application.
- The model, and why that one: I use Google Gemini because it is fast and easy to use.
- What the MCP server exposes, and what it deliberately does not: It allows users to view events and register. It does not allow direct database access.
- The database shape: I use separate tables for users, events and registrations to keep data organized.

## How I know it works

I ran 70 automated tests and all passed. Service coverage was 100% and overall line coverage was 85.61%. Exercise 5 passed all 16 checks. I also tested login, registration, cancellation and button sizes manually. These tests do not prove that the application has no bugs.

## What is wrong with it

The application has no rate limiting. Sessions are stored in memory, and MCP authorization tests are incomplete. These areas need improvement.

## The thing in this repository I did not write and cannot explain

I do not fully understand the Google OAuth token verification code. I need to learn more about it.
