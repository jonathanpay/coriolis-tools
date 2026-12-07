# Table data

`index.html` is the page that explains the Third Horizon tools' data file and hands out an empty one. `ctth-data-template.json` is that empty one.

It is a plain static page like the tools beside it — no front matter, no Liquid — so it works both when the site vendors this repository into `/tools/` and when you open the file straight from a clone.

## The template

Format `mission-board-data/1`, which the Mission Board, the System tool and Coriolis Sheets all read. 50 tables, 455 rows: every table id, its dice and its roll ranges, and no words.

One table arrives filled in. `mission.type` carries the mission generator's five pipe-separated fields — destination, complications, base reward dice, extra rewards, difficulty — and `generator()` throws without them. That is the page's own arithmetic rather than anything printed, so it belongs here. Its `n` is filled too, with the same difficulty word the fifth field already holds, because a table with no names at all counts as unsupplied and would be dropped.

`w.factionCount` keeps its `count` values for the same reason: they are machinery, not text.

**Everything else must stay blank.** `tests/private-data.test.mjs` checks it, row by row, and fails naming any row that carries words. That check exists because the first draft of this template — in an abandoned pull request on the old site repository — arrived with six of the book's own result names sitting in `w.spaceport`, and a filename-based exemption would have published them.

To allow a new table to carry machinery, add it to `TEMPLATE_MACHINERY` in that test with a predicate describing the shape its rows must match.

## Unfilled tables are not supplied

A table whose results are all blank counts as absent rather than as a table of empty strings:

- `ctth-mission` and `ctth-system` filter them out of `T` as they load.
- `ctth-sheets` drops them in `validateData`, and refuses an import where nothing at all has been filled in.

So someone can work through the template a table at a time, and the tools keep naming the table and result to look up until that table is done.
