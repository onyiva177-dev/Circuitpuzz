# Match notes — build vs. `circuit-puzzle-spec.pdf`

Read against the spec section by section. Everything tagged **CONFIRMED** or
**HIGH CONFIDENCE** in the source document is built as written. Everything
tagged **OPEN QUESTION** in the source document was, by the document's own
definition, genuinely unresolved — it could not be "built exactly as
specified" because the spec doesn't specify it. Those points are called out
below with the assumption I made, so nothing is silently guessed.

## §2 Screen anatomy — implemented as-is
All 8 regions present in `index.html` / `app.js`: timer row, level label,
control bar, message bar, board, program editor (all non-empty functions
shown as their own row, not tab-switched — `renderProgramEditor()`), toolbar
palette, stack preview strip.

## §3 Control bar
- Play/Pause, Step, Reset, Clear: built exactly as described (`app.js`
  `togglePlay` / `doStep` / `doReset` / `doClear`).
- **Layered-chevron icon — OPEN QUESTION in the spec.** I built it as the
  playback-speed toggle (cycles 1x → 2x → 4x), which is the spec's own
  leading guess ("position in the row... makes (c) slightly more likely").
  This is an assumption, not a confirmed fact — flag it if the real icon
  turns out to do something else.

## §4 Board & tile legend — implemented as-is
Purple / teal (diagonal-stripe) / orange tiles, void = death, star
collection, "collect every star not just reach one" win condition, turning
never causes death. All in `engine.js` `_execute()`.

## §5 Instruction model — implemented as-is, this was the core fix
- Every slot is a `(condition, command)` pair, not a bare instruction.
- F1/F2/F3 colour-locked (purple/teal/orange), F4/F5 uncoloured ("0"/"1"),
  each with a per-level slot count; 0 slots = hidden for that puzzle.
- F1 is always the unconditional entry point.
- No per-instruction repeat-limit — removed entirely, as instructed.
- Global 1000-tick safety cap implemented (`TICK_CAP` in `engine.js`),
  surfaced as an `INFINITE LOOP` message (see §7 below).
- Stack preview strip is a flattened look-ahead across the active call
  stack, capped at 40 icons, not a history log (`engine.js`
  `stackPreview()`).

## §6 Toolbox reference
- Move forward / turn left / turn right: implemented.
- Call F1 / F2 / F3 / "0" / "1": implemented, only shown for functions with
  ≥1 slot configured on the current puzzle.
- **Row 1 colour swatches — OPEN QUESTION in the spec (§6.3).** I built
  these as condition-selectors only (tap a swatch to arm "the next command
  I place should only fire on this colour"), with **no Paint instruction**.
  This is option (a) from the spec's own list — the leading guess, since a
  Paint mechanic is unconfirmed either way. If the live site turns out to
  have Paint, the toolbar and slot data model would need to grow a second
  field.
- **Instruction editing model — OPEN QUESTION (§10).** Built as: tap a
  command (and optionally a condition swatch) in the toolbar to arm it,
  then tap a program slot to place it — the reference engine's own
  "pick a piece, then tap a slot" two-step model, per the spec's suggestion.
  Tapping a filled slot with nothing armed clears it.

## §7 Message bar states
`EMPTY STACK`, `YOU DIED!`, `CORRECT!` implemented exactly as specified.
**`INFINITE LOOP` — the spec explicitly says this state's existence is
confirmed but its displayed wording in this skin is an open question.** I
used that literal placeholder text; treat it as a stand-in.

## §8 Level catalog
Every level was rebuilt to match its written shape and colour pattern:
- **Level 2** — diagonal staircase, purple only, 2-cell steps.
- **Level 3** — both variants: (A) the valley with a decoy left slope and a
  2-cell orange bottom; (B) the straight teal diagonal with a 2-cell orange
  marker.
- **Level 4** — both variants: (A) the orange-column/purple-row T-junction;
  (B) the sideways-T with the teal row, single purple cell, and orange
  dead-end stub.
- **Level 5** — the two-star cross (purple star tiles at both ends of an
  orange column, teal→orange branch to start) — this is the level that
  demonstrates "collect every star," per the spec.
- **Level 6** — straight teal/purple corridor, single star.
- **Level 7** — closed rectangular loop, mostly teal, one purple corner.
- **Level 8** — dense 5×5 star field, teal cross woven through, stars on
  (nearly) every remaining orange tile.
- **Level 9** — the spec explicitly says this layout is "too complex to
  reconstruct precisely from a phone-screen photo... deliberately not
  redrawn cell-for-cell," and is included only as evidence that the engine
  scales up at higher levels. I built a large (11×11) multi-colour maze
  with 15 scattered stars in that spirit — a representative large/complex
  board, not a claimed reproduction of the exact photographed layout.

Per the spec's own caveat, these are "close approximations... not
pixel-exact grids" — an exact reproduction is impossible from photos of a
phone screen, which the spec states directly. The **topology and colour
pattern** of every level matches the write-up.

Per §1.1 / §11.2, each level number is backed by a **pool** of layouts
(Levels 3 and 4 currently have two each, matching the two variants actually
observed in the spec) chosen at random per attempt, rather than one fixed
grid per level number.

**Slot-count formula — OPEN QUESTION (§10, explicitly "not enough clean
data points to reverse-engineer a formula").** I assigned a reasonable
increasing schedule per level (see `levels.js`, each level's `slots`
object), consistent with the one hard constraint the spec does give: "0"
present from Level 2 onward, "1" first appearing at Level 5.

## §9 Exam wrapper
Single 90-minute clock (not 95), counts down continuously, cannot be
paused or restarted once started, no attempt-count limit. Dying on a
puzzle does not end the attempt — only Reset/retry that puzzle; only the
clock reaching zero ends the attempt, per the flow diagram in §12.

## §10 Open questions — full list of what could not be "confirmed," with the
assumption made for each
| Question | Assumption made |
|---|---|
| Row 1 swatches: Paint vs condition-select vs both | Condition-select only, no Paint |
| Layered-chevron icon | Playback speed toggle (1x/2x/4x) |
| Slot-count formula | Hand-set increasing schedule (see table above) |
| Level pool size/selection | Random pool per level slot (2 variants for L3/L4, 1 each elsewhere) |
| Paint colour options | N/A — Paint not implemented |
| Instruction editing model | Toolbar-arm, then tap-slot-to-place |
| Failure state beyond death/empty-stack | `INFINITE LOOP` message at the 1000-tick cap |
| Progress-bar dot | Purely visual (not scrubbable) |

## §11 Recommended build approach — followed
Condition+command slot model, 5 functions with configurable slot counts,
"collect all stars" win condition, void/off-grid death, no per-instruction
repeat limit, pool-of-layouts content model, 90-minute non-pausable single
clock, no attempt limit, static PWA with install prompt and per-device
`localStorage` record of the most recent attempt's outcome.

## §12 Site map
Start screen, How-it-works (built as a modal, which the spec explicitly
allows in place of a route), Play screen, End screen: all implemented. The
optional in-session level-select overlay was **not** built — the spec
marks it optional ("if the build keeps that concept"), and the flow
(Start → Play, looping through the level pool → End on timeout → Start)
doesn't require it.
