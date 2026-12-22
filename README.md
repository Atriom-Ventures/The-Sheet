# The Sheet

(Formerly MultiTool.) An offline, installable shift tool: checklists, how-to cards, an assignment sheet, an inventory count with ordering, shift notes, a Crew board with breaks, follow-ups, and plain-text messages for team chat. A lead's phone can also make a **floor pack**, a file that gives a team member's phone what a shift needs and nothing that names anyone (see The floor pack, below).

**This repository holds no data.** It's an empty app. Content comes from private repositories that the app reads and writes through the GitHub API, with fine-grained tokens stored only on the phone. Phone-only things (shift notes, the Crew board, trainees, message drafts, the staffing plan, the counts in progress) never sync. A backup file, saved by hand, holds the synced parts plus trainees and the counts in progress (one per room); it never holds the keys, shift notes, the Crew board, message drafts, clash notes or the staffing plan (which comes only from its own phone-only file).

## Connections

More → Sync names them Floor, Inventory and Training, with a line on what each holds.

- **Floor** (one person; the book's repo): `book.json` and `state.json`: checklists, cards, the day, follow-ups, wins, the printed-copies log.
- **Inventory** (shared by everyone who counts and orders): `inventory.json` (lines, products, and what's flagged to order) and `counts.json` (saved counts, orders and their status). If no inventory connection is set, these two files sync to the book repo instead.
- **Training** (a team repo): `floorplans.json`, the floor plans; `card3.json`, the allergen card; `sidework.json`, the parked sidework plan (positions, procedures, tasks and lineups; see `js/sidework.js`); and `packet.json`, the training packet (see `js/packet.js`). It has no fallback: until it's connected, all four stay on the phone.

A phone runs in one of four modes. **Full** has the book. A phone with only an inventory connection is **count-only**: just the Order and More tabs. A phone that holds a floor pack is a **staff phone**: Now, Book and More, no connection at all (see The floor pack). A phone with none of these is **not set up** and offers the three choices at first open. `appMode()` in `js/sync.js` says which: `'staff'` (checked first, because a pack's book would otherwise look like a full phone's), `'full'`, `'inv'` or `'none'`.

Setup links: `#setup=owner/repo` prefills the book connection, `#setup=inv:owner/repo` the inventory one. On an iPhone, add the app to the Home Screen first and set up inside the installed app: its storage is separate from Safari's, and Safari may clear a tab's data after a week without a visit.

## Daily mode and setup mode

The app always opens in **daily mode**. It records the day and has no editors on any screen:

- Ticks, shift notes and reports, follow-ups, the Crew board and breaks, sign-offs, wins and messages.
- Counting, flagging and ordering, and marking an order received.
- Printing, and the search and filters for looking things up.

**Setup mode** is for changing how things are done: checklists, cards, the day and its jobs, the parked sidework plan (tasks, procedures, positions, lineups, Plan a day), floor plans, the training packet, the allergen card's rows, diet boxes and Kitchen checked, and inventory items, sections, products and How often. Deleting saved counts and orders is setup too. More's settings stay where they are.

- **Turning it on:** More → Setup mode → Turn on. A [bracket] blank in Follow-ups turns it on too, and opens that blank's editor.
- **While it's on,** a bar under the header of every screen says "Setup mode · Changes save as you go · Done". The quick view has no header, so no bar. A copy of the bar sits over the dimmed background when a sheet is open, so Done is always in reach.
- **Done** keeps what's typed in the open sheet the way the sheet's own Save does, closes it and turns setup mode off. A save that's refused leaves the sheet open, with its message, and setup mode on.
- **Closing a sheet by hand** (a tap outside it, its close button, Escape, Android's Back) keeps what's typed the same way while setup mode is on. A Cancel button throws it away. Anything that decides something (an approval, Kitchen checked) is never decided by Done or by closing.
- **Never saved.** It lives in memory: closing the app, or reloading, turns it off. Changing screen doesn't.
- **View-only keys** still see no editors for that file, even in setup mode. (The book's own editors have never checked access, and still don't.)
- **Staff phones:** `canSetup()` in `js/mode.js` is false on a phone that holds a floor pack and while See it as staff is on, so setup mode can't turn on there, and no editor is drawn.

The switch and its lists are in `js/mode.js`: every action only setup mode draws is in `SETUP_ONLY`, and every field or drag handle that writes without a Save is in `SETUP_FIELDS`. A setup-only action does nothing while setup mode is off, however it's reached. `tests/setup.test.mjs` sweeps every screen and sheet in both modes against those two lists.

## The screens

Five tabs, and a quick view for small screens (about 520×560 or smaller, like a phone's cover screen): big tiles for the current block, a note, the next check (the first one Now shows that isn't done), Crew and Order. The quick view belongs to a full phone: a staff phone, and See it as staff, never show it, even on a small screen.

- **Now** answers "what do I do right now?" (`js/today.js` works it out; `js/views/now.js` draws it). From the top:
  - **Note** and **Order**, each with where it stands ("2 notes · not sent", "3 on the list"). Note opens the shift notes, with the report one tap inside. Order opens the order pad (below).
  - **Crew**, under them, with who's on a break and whose is next ("8 on · next break Sam 10:30a"), in plain words with no flag. It opens the Crew board in a sheet over Now (below).
  - **The time block that's on:** its name, its times, how many are done, and its checks. Before the first block, the first one shows ("Starts at 7:00a"). After the last, the last one stays until midnight, because closing runs late. No later block shows. A check with no block of its own, or whose block is gone, shows all day under "Any time today".
  - **One line for what's left from earlier,** folded, with no red and no flag. It opens to the items, by block. One ticked there stays where it is until the line is folded or Now is opened again.
  - One line for an earlier shift's notes that never went out, if there are any.
  - The checks are the lead role's own lists, unless More → This phone → Your role picks another role that has one. Standards lists and drafts never show. The day's jobs aren't here: the assignment sheet says who has each one.
  - Ticks reset daily and stay on the phone. A banner shows after 7 days with no sync or backup.
- **Book** has four sections on one row, with Print beside them: **Day** (Blocks, Jobs and Checklists), **How-to** (the old Cards), **Maps** and **Packet**. Day → Jobs is the typed copy of the assignment sheet, which decides the day's sidework. Draft checklists show only in setup mode, and a how-to card's "Linked from" never names one. Old links keep working: `#book/lists`, `#book/sidework/checklists`, `#book/sheet`, `#book/cards` and `#book/allergens`.
  - **The sidework plan is parked.** Setup mode adds a fifth section, **Sidework**, with the plan whole: Tasks, Setup (positions, procedures and lineups) and Plan a day. Its cards in the Print menu and its [brackets] in Follow-ups show only then too. Daily mode shows none of it (its address opens Day → Jobs), and no floor pack holds it.
- **Order** (ordering and counting) is below.
- **Lead** has five sections in two rows: **Follow-ups** (with its number), **Crew**, **Messages**, **Sign-offs** and **Wins**. Crew is the same board Now's Crew button opens (The Crew board, below). Out-of-date printed copies sit at the top of Follow-ups and count in its number, each with a reprint button. A newer print of the same thing to the same place replaces the older copy.
- **More**, in order: Setup mode, Floor pack (a full phone in daily mode only), Sync (Floor, Inventory and Training), Printed copies (the full log, with Reprint and Remove), Backup, This phone, Links and About. `#lead/printed` opens More at Printed copies.

### The Crew board

`js/views/crew.js`. A whiteboard for the day, on this phone only, and it clears overnight: one line a person, in the order they come in, with their in time, name, scheduled break and actual break. Now's Crew button and Lead → Crew show the same board.

- **Adding someone:** In, Name and Break, then Add (Next on the keyboard goes along the boxes, and Done adds). Names used before are a tap. Times are typed short: 6, 1030 and 2 read as 6:00a, 10:30a and 2:00p (`readTime` in `js/util.js`; an in time with no a or p runs from 5:30a to 5:29p, and a break is the next such time after they come in). A name typed but not added goes on when the board is left, and one that can't yet stays in the boxes.
- **The scheduled break** can be typed or changed right on a person's line.
- **The actual break:** Start when they go, Back when they're back. A tap on a name opens everything about them: in, out, station, the scheduled break, and the actual times, which can be written in afterwards.
- **What it says about a break** (`personStatus`): a scheduled one is about time from 15 minutes before until they go, and overdue only past the breaks card's limit, 5 hours in (3 on a shift of 5 hours or less). With none scheduled, the card's marks count, as before 1.25. Someone with no out time is never overdue without a scheduled break, and isn't watched any more once they've had one, because the board can't tell a long shift from gone home. Overdue is the one red.

## The floor pack

A floor pack is a file made on a lead's phone (More → Floor pack → Make the floor pack) and posted in team chat. A team member opens it in The Sheet and gets what a shift needs, with no account, no password, no GitHub key and nothing synced. It never holds anything that names someone.

- **In it:**
  - The day's blocks, the assignment sheet's jobs, How-to cards with their categories, roles and checklists. Cards and lists marked draft stay out, and so do the lead role's lists. A job's deadline travels as yes or no.
  - The floor plans version in use.
  - The packet's cards, with each approval as a date only.
  - The allergen card, only while it is Kitchen checked, with the date only.
- **Never in it:** the sidework plan, Crew, follow-ups, wins, messages, trainees, sign-offs and skills, the staffing plan, the people list, links, lineups, shift notes, counts and inventory, the print log, the keys, and every `by`, approver and checker name. Free text goes in as written.
- **How it's built:** `makePack()` in `js/floorpack.js` copies only listed fields, part by part. `readPack()` checks a file in full and rebuilds it by the same list, so anything added by hand is dropped and a bad file changes nothing. Approvals and Kitchen checked travel as a date plus a fingerprint of the words, so a pack's parts can't switch one on and a change to the words turns it off. The fingerprint isn't a signature: someone who edits a forwarded pack by hand can work it out again, so the marks catch accidents, not tampering.
- **Making one:** the file is shared or saved with the phone's share sheet, then logged with the printed copies as "Floor pack", with the chat app's name as the place. It shows as out of date once the book changes and a newer one replaces it. The date is the revision, so an edit made the same day as a pack still reads "Up to date": make the pack again after any edit. A [bracket] blank in the book reaches staff as a highlighted "where?" that opens nothing, so fill blanks in setup mode first.
- **Opening one:** at first open the third choice, "The floor pack", then Open the floor pack, or More → Import a file. A phone that isn't set up opens a first pack, but only with no key and nothing of its own on it (the phone-only file, trainees, a Crew board, follow-ups, shift notes, message drafts, clash notes): otherwise it says so and asks for Erase this phone's data first. Full and count-only phones refuse a pack. A newer pack replaces the one on the phone and keeps today's ticks; an older one asks first. A pack made before 1.23 still opens, without the sidework plan those held.
- **The staff phone:**
  - Tabs: Now, Book and More. The Order, Lead and quick view addresses land on Now. The header chip says "Floor pack · date".
  - **Now** is the assignment sheet's jobs: the shift that's on, then everyone's, then the other shift's, folded. No one's name, and nothing to pick: the sheet on paper says who has each one. Ticks stay on the phone and reset daily.
  - **Book** is read only, with no Print: Day, How-to, Maps and Packet. Packet shows Approved with its date, or Draft. The allergen card opens as its five pages with the Kitchen checked date, or says it isn't in the pack yet.
  - **More** has the pack's date and Open a newer pack, the Look, About with Check for an app update, and Erase this phone's data, which is how it goes back to a normal phone.
  - It never calls GitHub, whatever starts a sync, and it refuses a connection, a backup, a restore and any other file.
- **See it as staff:** More → Floor pack → See it as staff shows a lead exactly what a pack holds, under a "Seeing it as staff" bar with Done. It starts only on a full phone in daily mode with no sheet open and no sync running. The phone's own data is held aside in memory, and nothing writes while it's on: saves, sync, Erase, backups and Import all refuse, and storage is locked. Done gives the phone back exactly as it was, and a reload ends it.

## Access

Access is managed on GitHub, not in the app. Each part of the app lives in its own private repo in the organization, and people get to parts through teams:

- Set the organization's base permission to **No permission**, so members see only what a team gives them.
- One team per job (for example, a team with **Write** on the inventory repo). Add **Read** for anyone who should only look.
- Keys for the organization use **All repositories**. A key only reaches what its owner has been given, so a new grant needs no new key.

Every sync asks GitHub what the key may do with each repo. Write: normal. Read: the part loads but nothing is sent, and the Order and floor plan screens go view-only. No access (removed from the team, or the key revoked or expired): that part stops syncing and says so. What's already on a phone stays there; removing access stops future syncing, it can't wipe a phone.

If a phone has unsent changes when its access drops to view only (say a count saved offline), they stay on the phone, unsent, and go up if write access comes back. Where someone else changed the same thing meanwhile, GitHub's version wins, so the late send can't undo it.

The data repos must stay private. If one is made public on GitHub, phones keep reading it but send nothing to it, and the sync status says why; changes wait on the phone until it's private again.

Synced files are tied to the repo's id, so renaming the repo or the organization doesn't restart anything. On a phone's first sync with a repo (a new phone, a restored backup), GitHub's copy wins any differences and anything only the phone has is added.

Adding a new part means a new repo, a new connection in `js/sync.js` and its screens; access to it then works the same way.

## Tests

`node tests/run-all.mjs` runs everything: sync between several phones against a fake GitHub, every screen drawing, the accessibility checks, print checks in a real Chrome (skipped without Chrome and Playwright for Python), and that app files never change without a new version. Node 20+, plus Python 3 with `lxml` for two of the accessibility checks. Details, and what the tests can't cover, in `tests/README.md`.

## Accessibility

Target: WCAG 2.2 level AA. Checked on 10/29/26 (1.4.0), by script (`tests/a11y`) and by reading the code, not yet with a screen reader on a phone:

- **Contrast (1.4.3, 1.4.11):** every text color on every background it's used on, in light and dark, is at least 4.5:1; form-field borders, the focus ring and the selected-tab mark are at least 3:1. `--band-text` is the blue for text, because `--band` is too dark for text in dark mode.
- **Names and labels (1.1.1, 1.3.1, 3.3.2, 4.1.2):** every field has a label; every button has a name, including icon-only ones; count steppers say which item they change ("Plus one, Coffee Lids"); decorative icons are hidden from screen readers.
- **Structure (1.3.1, 2.4.2, 2.4.6):** each screen has one page heading and its own page title, with no skipped heading levels. When the screen changes, focus moves to its heading so screen readers say where you are.
- **Sheets (2.4.3):** dialogs are modal; the page behind them is inert while one is open, and focus returns afterwards.
- **No time limits (2.2.1):** tap-twice deletes stay armed until you tap again or tap anything else, and the prompt is announced.
- **Errors (3.3.1):** a number the app can't read is marked invalid for screen readers, shown by more than color, and explained in words.
- **Targets and focus (2.5.8, 2.4.7, 2.4.11):** everything tappable is at least 24×24 px (most are 40 px or more); focus is always outlined and scrolls clear of the fixed header and tab bar.
- **Also:** smallest text is 12 px; motion is off when the phone asks for reduced motion; pinch zoom is never blocked.

Still to do: a pass with TalkBack (Android) and VoiceOver (iPhone); the printed cards are separate work. Likely gap on a staff phone, found in review and not yet tried with a screen reader: the allergen card is its five pages only, each labelled as a picture of the page, so a screen reader may not read the allergens in them (a lead's phone has the rows screen).

## Sync

- Works offline after the first load (service worker). Data lives in IndexedDB on the phone.
- GitHub's API is the only outside address the app contacts. Everything else, fonts included, ships with the app; the page's security rules allow nothing else, and `tests/offline.test.mjs` checks it.
- Syncs when you tap Sync, and quietly on its own when the app opens, comes back to the front or regains signal, after a count is saved or an order is placed, and about 20 seconds after an item edit or a flag.
- Merges three ways (last-synced copy, phone, GitHub), item by item. Saved counts and orders are new records, so two people's never collide. Bookkeeping fields (`updated`, `by`) never count as a clash.
- A deleted saved count stays deleted. The shared file keeps a marker (the count's id and when it was deleted, nothing else), so an old phone or an old backup that still has the count can't bring it back. If one phone deletes a count while another changes it (marks it placed, say), the count is kept and a note says so, so an order isn't lost.
- Saving a count or editing an item while a sync is sending is safe: the change stays on the phone and goes up in a quiet sync right after.
- If two phones change the same inventory field between syncs, the phone's value stays and a "Keep mine / Use theirs" prompt appears on the Order tab. Once that value changes again (someone settles on something newer), the prompt goes away, so an old prompt can't undo a newer change. For the book, the phone wins and a merge note is kept under More → Sync.
- Everything from the shared files is shown as text, never as page markup, since anyone with access can edit them (even by hand on github.com).
- Orders are records of their own, filed by Order placed: placed → received, with initials and dates. Two phones that each file an order before syncing keep both; if the two share lines and were filed within a day, the phone that syncs second is told, in case one order went out twice. Saved counts from before 1.8.0 can still carry an order that was never placed; it shows and can be marked, and reads "replaced" once there's a newer order.
- What to order is a shared list of flags on the lines (see Counting and ordering). A cleared flag stays cleared: each line keeps the time its flag was last cleared, and a flag only counts if it was set after that, so an old phone or backup can't bring one back. A flag and its amount travel together. Two phones flagging one line with different amounts get "Keep mine / Use theirs"; a phone whose flag went on the other phone's order, or was taken off there, gets a note. All of this is `mergeFlags` in `js/stock.js`.
- A phone on 1.7.1 or older can share files with a newer one without losing anything, but its saved counts have no room, so each becomes the first room's newest count. Update every phone before anyone counts by room.

## Floor plans

Book → Maps. Editing is setup mode's. Each room has walls, tables, bar seats, counters and labels (entrance, kitchen, window), drawn on a grid of squares. The whole floor is kept as versions:

- **In use:** the layout everyone works from. Changing it directly is allowed (for fixing a mistake), with a warning that older printouts are now out of date.
- **Drafts:** a copy of the whole floor for drawing the next layout ahead of a remodel. Nothing changes for anyone until someone taps "Use this one now". Then the old layout is kept as "not in use", with the dates it was in use.
- Rooms and tables keep their ids in every version, so a table is the same table before and after it moves. A room can be marked closed for work, with a note.

Tables move by dragging, or with the arrow buttons (no dragging needed, WCAG 2.5.7); every table and every corner of the walls can also be picked from a list of buttons. Printouts put each room on its own page with the version's name and the date it went into use, and a version going out of use makes its printed copies show as out of date in Lead → Follow-ups and More → Printed copies. Deleting a version leaves a deletion marker (its id only); rooms and tables never get one, because they live on in other versions.

## Allergen card

Book → Packet → Card 3 (the old link `#book/allergens` still opens it). One file, `card3.json` (schema 2, the redesign), holds a set of menu rows: dishes, sides, and the sauces, toppings and parts that go with them. Each row says which meals it's on, what goes out with it, its allergens and its three diet boxes. Each allergen on a row has a status:

- **In it, can't be left out.** Solid chip; listed on the back page.
- **In it as served, can be made without.** Solid chip; the back page says what to leave off (or lists it under Ask when nothing says what).
- **Ask** (not confirmed) and **Ask, check the label** (packaged). Dashed chip with a question mark: treat as in it.

**The diet boxes** (vegetarian, gluten-free, dairy-free) are promises, and each has four states: **Yes** (as served, solid), **Ask for it** (outlined, with the words to say, at most two conditions), **Ask** (not confirmed, dashed) and **blank** (don't promise it). One set of boxes holds for every meal. A box that breaks a rule (gluten-free Yes on a dish with gluten, or from a fryer that carries it; words that don't go with "Ask for it"; more than two conditions; an old lunch-only or dinner-only mark from the first layout) prints as Ask and is flagged on its row until someone fixes it. The checks are the redesign's `validate.py`, plus one: a Yes promises the plate as served, so what goes out with it counts too.

Shared equipment (a fryer, a flat-top, a toaster) is its own list: what it carries, which rows use it, and the words a gluten-free box uses to keep a dish off it. Those rows get its chip, and the back page lists it under each allergen it carries.

The five Letter pages are worked out from the rows every time they're shown: the front (what each allergen is, and how to read the menu pages), the back ("can't leave it out", by allergen across all menus), and a menu page each for breakfast, lunch and dinner, for expo: the three boxes first, then the dish and its chips, then the sauces and add-ons at the foot. Nothing is typed onto a page, so a menu change is one edit and no page can disagree with another. The app holds the layout only; every word about a menu, the word list for the boxes included, comes from the file. Ink everywhere; green, orange-brown and blue only for the three boxes.

Editing is setup mode's; looking and printing are daily. A row's editor takes a dish in the kitchen slip's order: name and meals, its allergens (a button each), shared equipment, what goes out with it, then the three boxes, each a four-way pick, with "Ask for it" opening a words field and the card's words as taps. The checks show at each box as you go. A dish saves half-finished (allergens still Ask, boxes still blank) but never with a box that breaks a rule. Fields the app doesn't know are kept. **Kitchen checked** is a name and a date tied to a fingerprint of everything the kitchen looked at, the boxes and their words included. Change any row, any shared equipment or any word, on any phone or by hand in the file, and the fingerprint no longer matches: every page prints "Draft · kitchen to check" until someone checks it again. Undoing the change doesn't bring the check back, and a box that breaks a rule keeps it from being checked at all. It's a guard against drift, not a signature: someone who edits the file by hand on purpose could forge it.

If two phones change the same row's allergens between syncs, every entry from both is kept (the ordinary merge would keep one phone's list). A diet box two phones changed to different things, or one changed and the other changed its words, goes blank. Either way the card screen names the rows to check, and the card can't be marked checked until someone has.

More → Import a file takes a card file as it is, with Kitchen checked clear. A first-layout file (schema 1) still imports; its old marks read as Ask until someone picks each one, and the packet leaves Card 3 out until the card is schema 2.

The card screen measures the pages with the app's own fonts and warns when one has grown past the bottom of the sheet, before printing too. Print with Letter paper, margins None, scale 100%. A view-only key can look and print.

## Counting and ordering

The Order tab has four screens: Order, History, Stock (counting, with Totals inside) and Items. The data and math behind them (rooms, what's on hand, flags, orders, unit conversion) live in `js/stock.js`; the screens live in `js/views/count.js`, and the order pad in `js/views/order.js`.

- **The order pad** is where the tab opens: a search box (name, brand or item #), then Buy again (up to ten of the lines ordered most, filled out from How often while there's little history), then every other line on the order sheet by section. Each line has one button for its usual amount, which turns into − and + once it's on. While anything is on the list, a bar above the tabs says how many, with Review and Ordered (two taps).

- **Two rooms.** Stock is counted in two rooms, each on its own: Servery (backup stock) and Kitchen (open, working stock), fixed in `PLACES`. Each room saves as its own count, on its own day, by anyone. A phone keeps one count in progress per room; switching rooms leaves the other waiting. A count saved before 1.8.0 has no room and reads as the first one.
- **Totals** adds the newest saved count of each room, line by line, in the line's unit today, and shows each room's date and who counted. The newest count of a room replaces the older one whole: a line it leaves out reads "not counted" there and adds nothing. History tags the count each room's total comes from "In Totals".
- **Cases and loose.** A line whose product has a per-case number is counted as full cases plus loose units, added up into the line's unit. A count is stored as one number in the line's unit. Changing the unit or the per-case number converts it or clears it (`reconcileUnits`), never leaves it standing in a unit it wasn't counted in. Saved counts remember the unit, and the per-case number when counted as cases plus loose.
- **What to order is flagged by hand**, with + on the order pad, the Order button on any Stock line, or the tick on Items. Nothing is worked out from minimums anymore; they stay in the file and show only under More in an item's panel. The flag and its amount are saved on the line, so everyone who orders sees one list. The amount is a whole number, in cases when the product to order has a case size, otherwise in the line's unit. Only lines on the order sheet can be flagged, and moving a line off the sheet or back on clears its flag.
- **Review** lists the flagged lines with what's on hand in both rooms, the product to order, who flagged it, the amount and Remove. Then the message for team chat (Copy, Share), and Order placed (the same as the pad's Ordered), which takes two taps, files an order record next to the saved counts and clears the flags it used. If the list changes after the message was copied (the other phone flags a line), the screen says what changed, and Order placed says so on its first tap. Orders anyone placed in the last two weeks that haven't arrived show at the top.
- **How often.** Each line is in one of four groups: Every few days, Weekly, Monthly, Not regular. Stock, Items and the printed sheet group by it, then by section A to Z.
- **Items** is a ledger: Order tick, name, Size and How often, sorted by how often, A to Z, or to order. Daily, you can tick to order and open a name to see what's on hand; changing an item is setup mode's. In setup mode, tapping How often steps to the next group, and tapping Size opens "How it's counted" rather than stepping the unit, since some steps can't be converted and would clear a count. Tapping a name opens a panel with what's on hand and the order amount; in setup mode it also has the case size steppers and every other field under More.

## Printing

Prints a revision stamp on every page and keeps a log of where printed copies went (More → Printed copies), so stale copies are easy to spot.

The blank count sheet has a column to write in for each room and one for what to order, in the Stock screen's order, with what each line is counted in under its name.

Phone browsers print after `window.print()` returns and report "afterprint" at once, so a printout stays in place (print only, never on screen) until the first tap or key back in the app. Whatever comes first in a printout never starts a new page, and printing waits for the history step that closing the Print sheet makes. `tests/print-phone.py` checks this in Chrome. Firefox and Safari aren't covered by any test here.

## Building

Internal names stay as they were (the IndexedDB name `multitool`, backup type `multitool-backup`, private-file type `multitool-private`) so older backup files still import.

No build step: plain HTML, CSS and ES modules. To release a change, bump `VERSION` in `sw.js` (and `app.version` in `js/main.js`) so installed copies pick it up. Every merge that changes an app file needs a version of its own: a phone only fetches the app again when `sw.js` changes, so a second fix merged under a number that was already out never reaches phones that took the first. `tests/version.test.mjs` checks against main. Notes and tests don't count as app files.

The app's address is https://sheet.atriomventures.com. GitHub Pages reads it from the `CNAME` file at the root, so keep that file: without it the site falls back to its github.io address. A phone's saved data and keys belong to the address it was set up on, so changing the address means setting every phone up again.

Fonts (in `fonts/`): Atkinson Hyperlegible, IBM Plex Mono and Sofia Sans Extra Condensed, all under the SIL Open Font License (license files alongside). They were made from the google/fonts repository's files, cut down to Latin and Latin-extended letters, and saved as WOFF2.
