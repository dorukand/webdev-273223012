# UI checklist

<!-- Exercise 4 hands this in. Tick an item only when you have checked it, and replace
     the "how I checked" line with what you actually did. An unticked box is not a
     failure: it is a gap you then write into READINESS.md. A ticked box you cannot
     demonstrate at the defence is worse than an unticked one. -->

"Modern" is not a style. It is a short list of things a user notices when they are
missing: the screen tells you what is happening, you can get through it with a keyboard,
the text is readable, and nothing jumps around while it loads.

## Layout and typography

- [x] **One spacing scale and one type scale.** Sizes come from a small set of design tokens, not from numbers typed where they were needed.
  - how I checked: Reviewed CSS and HTML. Explicit spacing and font sizes use shared design tokens.
- [x] **Responsive at 380, 768 and 1280 pixels wide.** No horizontal scrollbar, no text running under another element.
  - how I checked: Tested the events page at 380, 768 and 1280 pixels. No visible overflow or overlapping text.
- [x] **Nothing jumps while the page loads.** Images and cards reserve their space before their content arrives.
  - how I checked: Measured an initial layout shift of 0.239. After rendering the organizer panel based on the session role, no layout shifts were reported during the final organizer and student page reload tests.

## The four states, on every screen

A screen that only handles "it worked" is a screen that lies to the user on the day it matters.

- [x] **Loading.**
  - how I checked: Observed the loading message under 3G throttling. Exact timing was not measured. Login also displayed Signing in during a pending request.
- [x] **Empty.**
  - how I checked: Simulated an empty API response and observed the empty message. Empty state is not applicable to the login form.
- [x] **Error.**
  - how I checked: Blocked the events API and observed a readable error message. Invalid login credentials also displayed an error.
- [x] **Success.**
  - how I checked: Registration and cancellation updated the available places without reloading. Successful login redirected to the events page.

## Keyboard and accessibility

- [x] **The main flow works with the keyboard alone.** Sign in, do the core action, sign out, without touching the mouse.
  - how I checked: Signed in, registered, cancelled and signed out using the keyboard.
- [x] **The focused element is visible.** A `:focus-visible` outline that is not switched off.
  - how I checked: Used Tab and observed a visible focus outline around the Register button.
- [x] **Text contrast is at least 4.5:1.** Name the tool you measured with.
  - how I checked: Measured nine text and background color pairs using a Python WCAG contrast calculator. All passed, with ratios from 5.17:1 to 14.63:1.
- [x] **Every input has a label** a screen reader reads, not just placeholder text.
  - how I checked: Inspected HTML and verified matching label for and input id attributes.
- [x] **The page has a correct `<title>` and `lang`.**
  - how I checked: Verified descriptive titles and lang=en in both HTML pages.
- [x] **Touch targets are at least 44 pixels.**
  - how I checked: Measured with browser DevTools: all 9 visible organizer controls and all 4 visible login controls were at least 44 by 44 CSS pixels. On 29 December 2026, I also measured the student buttons: Sign Out (114.66 x 44), Register (112.03 x 44), and Cancel Registration (198.26 x 44). All three met the minimum size requirement.

## The model feature

- [x] **It shows that it is thinking.** A model call is slow and a free service may have been asleep; a frozen button is the worst possible answer.
  - how I checked: Observed the Generating description message and disabled button during the API request.
- [x] **It shows when it failed,** and the rest of the screen still works.
  - how I checked: Blocked the suggestion API request. An error message appeared and manual editing remained available.
- [x] **The user can tell the model's suggestion from a fact.** It is labelled as a suggestion, not presented as data the app knows.
  - how I checked: The Suggest Description button identifies the generated text as a suggestion.

## Decisions

- [x] **Dark mode, or a written decision not to have one.**
  - what I decided and why: Light mode only, to prioritize core functionality and accessibility.

## Evidence

<!-- Screenshots of at least the four states of one screen, and of the model feature
     thinking and failing. A link to them is enough; they do not have to be in the repo. -->

- ![Loading state](ui/loading.png)
- ![Content state](ui/content.png)
- ![Empty state](ui/empty.png)
- ![Error state](ui/error.png)
- ![Model thinking](ui/model-thinking.png)
- ![Model failure](ui/model-error.png)
