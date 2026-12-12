# Coriolis tools

Browser-based prep and play tools for two tabletop games: *Coriolis: The Third Horizon* and *Coriolis: The Great Dark*. Unofficial and unaffiliated — bring your own books. Everything runs in the browser, and what you save stays in it.

Published at https://jonathanpay.com/tools/ under the Tabletop Tools heading. This repository is the source; the site vendors a tagged release into its own `tools/` at build time, so the tools keep their existing addresses.

Extracted from `jonathanpay/jonathanpay.github.io` in December 2026 with the history of every file.

## The tools

### Coriolis: The Third Horizon

| Path | What it does |
|---|---|
| `tools/ctth-mission/` | Mission Board. Posts jobs for any group concept and rolls the trip there leg by leg: encounters, jumps, misfortunes. |
| `tools/ctth-system/` | System. Charts a system's stars, bodies in AD and portal links, and rolls planets, gas giants and asteroid belts. |
| `tools/ctth-atlas/` | Atlas. Builds a map from a blank page: star systems, portals, unstable portals, dangerous areas, and each system's worlds. |
| `tools/ctth-sheets/` | Coriolis Sheets. Editable character, spaceship, system, mission and NPC sheets, generated from tables and printable. |
| `tools/ctth-readings/` | Icon Readings. Reads the Icon deck as a spread — an NPC, the twist in a job, or the shape of a story. |
| `tools/ctth-data/` | Not a tool: the page explaining the data file these three read, with an empty template to fill in from your own books. |

### Coriolis: The Great Dark

| Path | What it does |
|---|---|
| `tools/ctgd-voyage/` | Voyage Chart Table. Plots Slipstream routes across the Charted Sphere and runs the voyage with Hull and Morale tracked. |
| `tools/ctgd-delve/` | Delve Table. Rolls a ruin through the whole creation chain, paints its map, then runs the descent with supply, hazards, scans, camps, shards and a log. |
| `tools/ctgd-sheets/` | Great Dark Sheets. Editable Explorer, ship, NPC, delve and voyage log sheets, printable in A4 landscape. |

### Shared

`tools/ctth-campaign.js` and `tools/ctgd-campaign.js` are the campaign stores — the tools for one game share a campaign through them. `tools/ctth-horizon.js` and `tools/ctgd-sphere.js` hold each game's map geometry.

`tools/ctth-nav.js` draws the strip along the top of every Third Horizon page: the active campaign, a switcher, and links between the tools.

**Campaigns.** A browser can hold several Third Horizon campaigns (`ctth-campaigns-v1` indexes them). The first keeps the original keys, so nothing was migrated. Any other gets its own store (`ctth-campaign-v1:<id>`) and a `c-<id>/` prefix on the state the tools keep (Mission Board and System log, board, voyage and worlds; Atlas maps; Sheets archive; saved readings). A tool asks `CtthCampaign.scope(key)` for the key to use. Imported table data, presets and theme are never prefixed. A page works in the campaign that was active when it loaded, and switching reloads it.

The tools load these with absolute paths (`/tools/ctth-campaign.js`), so they must be served from `/tools/`, not from a subdirectory.

## Private data

Several tools read tables transcribed from the printed rulebooks. **That data is never committed here, and no tool ships with a pack.** It lives in the private `jonathanpay/coriolis-rpg` repository under `Tools Data/`, as `*.private.json`, and is imported in the browser, where it is held in that device's localStorage only. Nothing is fetched from the network.

| Tool | File |
|---|---|
| `tools/ctgd-delve/` | `ctgd-delve-data.private.json` |
| `tools/ctgd-sheets/` | `ctgd-sheets-tables.private.json` |
| `tools/ctth-sheets/` | `ctth-sheets-tables.private.json`, `ctth-sheets-presets.private.json` |

A tool with no pack still works for editing, printing, backup and campaign sharing; only generation is off, and it says so. A table left blank in a part-filled pack counts as not supplied, so a pack can be typed up one table at a time.

`tools/ctth-data/` hands out an empty template for the Third Horizon tools — table ids, dice and roll ranges, no words — and explains how to fill it in. It is committed here and public on purpose: it carries no book text, and the guard checks that row by row rather than trusting its name.

`tests/private-data.test.mjs` is the guard. It fails if a tracked file declares any book-derived format, if a tracked file is named `*.private.*`, or if `.gitignore` loses its `*.private.json` or `/private/` rule. When a tool gains a data file, add its format to `BOOK_FORMATS` there.

It was narrower until December 2026 — it only knew `ctgd-*` formats — which is how The Third Horizon's Atlas Compendium tables sat in a public repository: they declare `coriolis-sheets-data/1`, so nothing looked at them.

`_notes/ctgd-tools-prd.md` is the Great Dark tools' spec. It names rules by section number and carries no rulebook text, no table contents and no effect wording. Keep it that way.

## Tests

    node --test "tests/*.test.mjs"

132 of them, Node 22 or later, no dependencies. They cover the pure logic: campaign stores, delve generation and runtime, map geometry, and the sheet models.

Five check a real table pack against the printed books, so they are skipped unless the private data is to hand. To run them, point `CORIOLIS_DATA` at the directory holding it:

    CORIOLIS_DATA="../coriolis-rpg/Tools Data" node --test "tests/*.test.mjs"

A `coriolis-rpg` clone sitting beside this one is found without the variable.

## Releasing to the site

The site's `deploy.yml` checks out a tag from this repository and copies `tools/` into its own. So: commit, tag, push the tag, then bump `CORIOLIS_TOOLS_REF` in the site's workflow.

    git tag -a v1.1.0 -m "What changed"
    git push origin v1.1.0

Until the tag in the site workflow moves, the live site keeps serving the previous release.
