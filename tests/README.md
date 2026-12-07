# Tests

Run from the repo root with Node 22 or later:

    node --test "tests/*.test.mjs"

132 tests, no dependencies. They cover the pure logic of the tools in `tools/`: the campaign stores, delve generation and runtime, map geometry, and the sheet models. Anything that needs a browser is not tested here.

## The two kinds

**Machinery** tests run always. They check what the page owns — dice, ranges, lookups, generator plumbing, validators — against the invented packs in `fixtures/`. Those fixtures carry nothing from any book: the table ids and dice match a real pack's shape, which the Great Dark principle puts on the page anyway, and every row's wording is made up.

**Transcription** tests check a real pack against the printed books: that every roll has exactly one row, that the awkward overlapping printed ranges were read the way we decided, that the reward figures come out right, that the presets kept their stat blocks. They need the private data, which is never committed, so they skip wherever it isn't present — five of them. To run them:

    CORIOLIS_DATA="../coriolis-rpg/Tools Data" node --test "tests/*.test.mjs"

A `coriolis-rpg` clone beside this one is found without the variable. A skipped run is not a pass: if you have changed a pack, run them.

## The guard

`private-data.test.mjs` fails if rulebook data is ever committed here — a tracked file declaring a book-derived format, a tracked `*.private.*` file, or a `.gitignore` that has lost its rules. Add new formats to its `BOOK_FORMATS`. It replaced a narrower guard that only knew `ctgd-*` formats, which is how The Third Horizon's Atlas Compendium tables went unnoticed in a public repository.

## History

These tests and the tools they cover were in `jonathanpay/jonathanpay.github.io` until December 2026. The email tools and the Email Maturity Assessment, which also lived there, moved to `jonathanpay/hea-email-tools` in November 2026.
