# Usage

| Date | Tool | Input tokens | Output tokens | Credits (if no tokens) | List-price cost |
|---|---|---|---|---|---|
| 2026-12-01 | Gemini CLI (3.5 Flash-Lite) | 27470 | 167 | - | $0.006 |
| 2026-12-02 | Gemini CLI | N/A | N/A | - | N/A |
| 2026-12-02 | Gemini CLI (3.5 Flash-Lite) | 595461 | 2121 | - | $0.044 |
| 2026-12-04 | Gemini CLI (3.5 Flash-Lite) | 3270137 | 13280 | - | $0.296 |
| 2026-12-04 | Gemini CLI / ChatGPT | N/A | N/A | - | N/A |

Pricing source: https://ai.google.dev/gemini-api/docs/pricing

Prices per million tokens:
- Input: $0.30
- Output: $2.50
- Cached input: $0.03

Estimated costs include cached input discounts.
The free tier was used, so no actual payment was made.
N/A means that session statistics are unavailable.
Exercise 3 usage notes:
- Cached input tokens: 2658657.
- The estimated cost uses the pricing rates listed above.
- Some session statistics were unavailable due to
  API errors and interrupted sessions.
- Manual implementation continued with ChatGPT guidance.

## Exercise 4 usage

- Tools: Gemini CLI and ChatGPT.
- Exact session token counts and costs: N/A.
- Some session statistics were not collected.

## Exercise 5 – AI-assisted peer review

| Session | Tool and model | Requests | Input tokens | Cached tokens | Output tokens |
|---|---|---:|---:|---:|---:|
| Pass A | Gemini CLI – Gemini 3.5 Flash-Lite | 19 | 411299 | 291495 | 972 |
| Pass B | Gemini CLI – Gemini 3.5 Flash-Lite | 6 | 111077 | 85174 | 1685 |
| Total | Gemini CLI | 25 | 522376 | 376669 | 2657 |

- Pass A: Security-focused review.
- Pass B: Independent review of authorization, architecture, MCP, model integration and accessibility.
- Both sessions used read-only plan mode.
- Token counts were recorded from Gemini CLI session statistics.
- Exact monetary cost was not verified.
- ChatGPT was also used for manual verification guidance and documentation. Its token usage and cost were not available.

## Exercise 5 - Review fixes usage

- Tool: ChatGPT.
- Used for regression tests, fixes, verification and documentation guidance.
- Exact token usage and monetary cost were not available.