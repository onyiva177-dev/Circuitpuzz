# Circuit Puzzle

A build of the mechanics reconstructed in `circuit-puzzle-spec.pdf` — a
colour-conditional robot-programming maze (a re-skin of RoboZZle), wrapped
in a non-pausable 90-minute exam clock.

Static site, no build step, no dependencies. Just HTML/CSS/JS + a manifest
and service worker for installability.

## Deploy

**Vercel:**
1. Push this folder to a new GitHub repo.
2. In Vercel: **Add New → Project → Import** the repo.
3. Framework preset: **Other**. Build command: none. Output directory: `./`.
4. Deploy.

**Locally:** any static file server works, e.g. `npx serve .`

## Files

| File | Purpose |
|---|---|
| `index.html` | Start / Play / End views + How-it-works modal (spec §12 site map) |
| `styles.css` | Visual design |
| `engine.js` | Puzzle engine: instruction model, movement, win/death rules (spec §3–§7) |
| `levels.js` | Level pool — layouts reconstructed from spec §8 |
| `app.js` | View routing, rendering, timer, interaction, local record, PWA install |
| `manifest.json` / `sw.js` | PWA installability + offline app-shell cache |

See `MATCH_NOTES.md` for a line-by-line confirmation against the spec, and
for the explicit assumptions made on the spec's own flagged open questions
(§10) — those points were genuinely unresolved in the source document and
could not be built without picking an answer.
