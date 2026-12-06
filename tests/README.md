# Tests

Run from the repo root with Node 22 or later:

    node --test "tests/*.test.mjs"

122 tests, no dependencies. They cover the pure logic of the tools in `tools/`: the campaign stores, delve generation and runtime, map geometry, and the sheet models. Anything that needs a browser is not tested here.

`ctgd-campaign.test.mjs` also guards the private data rules — that `.gitignore` still blocks `*.private.json` and `/private/`, and that no committed file carries rulebook text. If one of those fails, fix the repository rather than the test.

These tests and the tools they cover were in `jonathanpay/jonathanpay.github.io` until December 2026. The email tools and the Email Maturity Assessment, which also lived there, moved to `jonathanpay/hea-email-tools` in November 2026.
