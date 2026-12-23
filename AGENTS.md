# Notes for coding agents

The house rules are in `CLAUDE.md`. They apply to every agent, not only Claude: read it first, then `README.md` and `tests/README.md` (what each test checks). This file adds what an agent needs for a UI polish pass, the usual job handed to any agent. The file names below are as of 1.23.0; if the code has moved on, go by the code.

## What this is

The Sheet is a phone web app (an offline PWA) a lead server uses to run dining-room shifts:

- **Now:** a note, an order, the day's crew, and the checks for the time block that's on.
- **Book:** a reference library.
- **Order:** ordering and counting stock.
- **Lead:** the lead's tools.
- **More:** settings.

It's plain HTML, CSS and ES modules, with no build step and no dependencies. This repo holds the app only. Its data lives in private repos you don't have and don't need. A merge to `main` publishes to every phone, so Mitch, the owner, merges every change himself.

**Polish means** how it looks, and how it sits under the thumb. It isn't new features, new behavior or a redesign. Every button that works today must still exist and work the same way.

## In a polish pass you may change

- **The look,** in `app.css`: spacing, sizes, type, colors, borders, shadows, corners, icon size and alignment, focus styles, small transitions.
- **The layout of a screen,** in `js/views/*.js` and the screen code in `js/shift.js`, `js/msgs.js` and `js/cardsheet.js`:
  - the order of panels and buttons
  - which button is the main one
  - grouping
  - the wording of labels, hints and empty states, in the house terms below
- **The header and tab bar,** in `js/main.js`: their markup only.
- **When things fold or open:** only the items Mitch names, one at a time (see Folding, below).

## You must not change

1. **Data and logic.** Leave these alone:
   - `js/sync.js`, `merge.js`, `state.js` and `db.js`
   - `stock.js`, `orderlog.js`, `packet.js`, `card3.js` and `floorpack.js`
   - `today.js`, `mode.js`, `print.js`, `util.js` and `app.js`
   - in `js/main.js`, the routes, the small-screen rule and the action wiring
   - in `js/ui.js`, the sheet functions (`openSheet`, `closeSheet`, `keepSheet`, `dismissSheet`, `setSheetBody`, `sheetTop`)

   Nothing changes in what's stored, its shape, its ids, or how it saves, syncs or merges. Don't touch `tests/fixtures/`.
2. **Printing.** Leave alone:
   - every `@media print` block in `app.css`
   - `js/print.js`, `js/card3pages.js` and `js/packetpages.js`

   The allergen card is a safety document, measured to fit Letter paper with the app's fonts. A change to fonts, sizes or page CSS can push a page off the sheet.
3. **The hooks the code and tests rely on.** Don't rename or remove:
   - any `id`
   - any `data-act`, `data-id` or other `data-*` attribute
   - any class a script reads (`.grp`, `.tasks`, `.open` and `.grp-b` among them; search the JS before touching a class)

   To restyle something, add a class. Keep every `aria-*` attribute, and keep each fold button's `aria-expanded` and `aria-controls` true.
4. **Setup mode.** Daily screens show no editors.
   - Every editor is drawn only when `setupOn()` allows it; in each view that's `ed()`.
   - Every editor's action is listed in `SETUP_ONLY` or `SETUP_FIELDS` in `js/mode.js`.
   - Never move an editor outside that check, and never add an Edit button or a second switch.
   - Add no new editors in a polish pass.
5. **Escaping.** Every value from the data goes into the page through `esc()`, numbers included. Any markup you add that shows data keeps doing so.
6. **Outside resources.** Add no web fonts, CDNs, icon packs, frameworks, npm packages or build step.
   - The page's security policy in `index.html` allows only the app's own files and `api.github.com`. Anything else fails silently and breaks offline use.
   - Don't change that policy.
   - Use the three fonts in `fonts/` and the icons already in the code.
7. **Real content.** This repo is public. Put no real names, rooms, places, menu items or people anywhere: code, hints, placeholder text, tests, commit messages or pull request descriptions. Use generic examples (main room, patio, table 12). If you're shown a screenshot from a real phone, copy none of its words into the code. A check on every pull request looks for the work-specific words.
8. **Formatting.** Keep each file's style (`app.css` is compact, one rule per line).
   - Don't reformat, reorder or tidy code you aren't changing.
   - Don't delete code that looks unused.
   - The diff should be only your change, so it can be reviewed on a phone.
9. **`main`.** Never push to it. Work on a branch and open a pull request.

## Decisions Mitch has made (keep them)

- **Calm, with the smallest learning curve.**
  - Daily mode records the day.
  - Setup mode holds every editor: one switch in More → Setup mode, with a bar and Done.
  - Daily screens get no boxes, dropdowns or toggles to fiddle with. The Crew board (1.25) is the one Mitch asked for: it's typed like his whiteboard, so its boxes are few, read short times, and stay put.
- **No warnings about unassigned work.** No Late, Soon, Needs someone or similar labels. Now has no tags at all. An overdue break on the Crew board is the one red, and Now's Crew button only says whose break is next.
- **Now shows one time block.** Note and Order on top, Crew under them, then the block that's on with the lead's own checks, then one line for whatever is left from earlier. No later blocks, and no jobs.
- **The assignment sheet decides sidework.** Its typed copy is Book → Day → Assignment sheet. The old sidework plan left the app in 1.26: don't bring any of it back, and leave its file in the Training repo alone.
- **The look's identity is "the pass":**
  - a dark heat-lamp panel for what's happening now
  - quiet ticket-rail lists below
  - navigation under the thumb
  - Order keeps the blue bands of the paper order sheet
  - fonts: display headings in Sofia Sans Extra Condensed, body text in Atkinson Hyperlegible, small labels and counts in IBM Plex Mono

  Polish this look; don't replace it.
- **House terms, exactly:**
  - Crew, never Floor or board
  - How-to, never Cards
  - Day → Assignment sheet, never Jobs or Sheet
  - Sign-offs, Follow-ups and Wins
  - Setup mode and daily mode
  - Floor pack and See it as staff

  Floor, Inventory and Training are the three connections.

## Where it has to work

- **Widths:** phones 360 to 412px wide, and the tests use 384px.
  - Nothing scrolls sideways at 384px.
  - Book's four sections fit on one row, and so do the five in setup mode.
  - Lead's five sections wrap to two rows.
- **A Galaxy Z Flip's cover screen** (about 520×560 or smaller) shows the quick view, big tiles, on a full phone only.
- **Safari on iPhone.** Watch fixed elements, safe areas and tap zoom.
- **Light and dark,** plus "match the phone."
  - Colors are CSS variables at the top of `app.css`.
  - The dark values are written twice, once in the `prefers-color-scheme` block and once in `:root[data-theme="dark"]`. Change both.
- **Four kinds of phone,** each with its own tabs (`tabsNow()` in `js/main.js`):
  - **Full:** Now, Book, Order, Lead and More.
  - **Count-only:** Order and More.
  - **Staff:** a phone that opened a floor pack. Now, Book and More, with no editors and no names.
  - **Not set up:** More, with three choices.

  There's also See it as staff: a full phone previewing a staff phone, under a yellow bar with Done.
- **Accessibility: WCAG 2.2 AA.**
  - Text contrast 4.5:1; borders and focus 3:1; in both looks.
  - Add every new text and background pair to `PAIRS` in `tests/a11y/contrast.py`.
  - Icon-only buttons need an `aria-label`.
  - Tap targets at least 24×24 CSS px; 44 is better.
  - Keep the headings, the visible focus and the reduced-motion rule.

## Folding (when groups open and close)

This is behavior, not look, and it's where past bugs have been. The rules for Now:

- On a lead's phone one thing folds: the line for what's left from earlier. It starts folded, and only a tap opens it.
- An item ticked there stays where it is until the line is folded or Now is opened again, so nothing moves under a thumb.
- On a staff phone each group of jobs folds. The shift that's on and everyone's jobs start open, the other shift's folded.
- A tick, a sync or the once-a-minute redraw never folds or opens anything. A fold the person makes holds until the day ends (or nothing is left; or, on a staff phone, the shift changes).

**Where the code is:**

- What's on, and what's left: `today()` in `js/today.js`. A staff phone's groups: `staffNow()` in `js/floorpack.js`.
- The memory of folds is `openOf`, `kept` and `resetNow` in `js/views/now.js`.
- Count's sections, More, Lead and the allergen card screen have folds of their own.

**To change one,** Mitch has to name that change. Then:

- Make it its own small pull request.
- Update `tests/today.test.mjs`, or that screen's test, in the same commit.
- Say in the description exactly which rule changed.

Otherwise, write the idea up as a proposal and leave the code alone.

## Check your work

- **Run `node tests/run-all.mjs`** (Node 20 or newer). Everything must pass.
  - The markup check needs Python 3 with `lxml`.
  - The real-browser steps need Chrome and Playwright for Python, and are skipped without them.
  - Report how many steps passed and how many were skipped.
- **GitHub runs the same suite on every push** (`.github/workflows/tests.yml`), with nothing skipped. A pull request shows a pass or a fail on its latest commit. A batch isn't done while it fails.
- **The tests that usually catch UI changes:**
  - `everywhere`: every screen and sheet, drawn with markup in every value.
  - `setup`: taps every button in daily mode, and fails if an editor appears.
  - `shell`: boots all five kinds of phone.
  - `now-phone.py`: Now at 384px, and taps straight after typing. `crew-phone.py`: the same for the Crew board.
  - `book-lead-more.py`: the section rows at 384px.
  - `a11y/markup.py` and `a11y/contrast.py`.
- **If a test fails, fix your change, not the test.** Change a test only when it checks the exact behavior Mitch asked you to change, and say so.
- **Look at it:** each changed screen at 384px, light and dark, with the made-up data. That's `tests/lib/fixtures.mjs`, and `tests/staff-phone.py` shows how to load it into a phone.

## Hand it back like this

- **Small batches:** one screen or one kind of change per branch, so Mitch can try it on his phone and back it out.
- **The version:** bump it once per branch, one patch above `main`, to the same number in both places:
  - `VERSION` in `sw.js` (`'mt-X.Y.Z'`)
  - `app.version` in `js/main.js`

  A phone only fetches the app again when `sw.js` changes. Any new file goes in `SHELL` in `sw.js`, but it's better to add none.
- **The pull request says:**
  - what changed, screen by screen, in plain words
  - before and after at 384px, light and dark, if you can make pictures
  - the test results
  - anything you weren't sure of, or chose not to do
