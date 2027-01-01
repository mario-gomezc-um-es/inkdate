# Ink Date for Supernote

Put today's date on the page with one tap, in one of fifteen typeset designs, and jump to any
day of a note with a small calendar. Made as a companion to
[Inkdex](https://mario-gomezc-um-es.github.io/inkdex/).


## Install

The easiest way is from the tablet: open InkHub on your Supernote, search for Ink Date and
install it. You can also download `inkdate.snplg` from the
[Releases](https://github.com/mario-gomezc-um-es/inkdate/releases) page, copy it to the `MyStyle` folder on the Supernote and add it in
Settings > Apps > Plugins. Made and tested on a Manta; it should work on the Nomad too.

It works alongside [Inkdex](https://github.com/mario-gomezc-um-es/inkdex-plugin), which exports notebooks to PDF with an index and a calendar, and [InkShapes](https://github.com/mario-gomezc-um-es/inkshapes), for shapes and maths figures.

Bugs and ideas are welcome in [Issues](https://github.com/mario-gomezc-um-es/inkdate/issues).

## What it adds

It adds two toolbar buttons, only in notes. **Date** writes today's date in your style at the
corner you picked with one tap, and nothing opens; with "Ask each time" on, a small list of styles
opens in the corner instead.

**Calendar** opens a small month view in the top-right corner. Every page counts on the day it was
created, which the Supernote keeps inside the note file and never changes when you edit the page
later, so correcting last year's notes doesn't move them. Dates placed with Ink Date count too.
Days with pages are filled, and tapping one opens the first page of that day. Arrows only move
between months that have pages. If the note spans more than two years it shows months instead
of days. Touching anywhere outside the card closes it, so you can go straight back to writing.
Settings are opened from here.

Ink Date asks for read and write access as soon as one of its panels opens, so the first date
never fails halfway. Pick «Always allow» and it won't ask again. Nothing runs in the background:
code only runs when one of these buttons is pressed, and Ink Date never touches the pen or the
screen settings.

## Styles

Fifteen designs, all set in Computer Modern (the LaTeX typeface). Seven borrow from LaTeX
itself: Theorem («**Date.** *Tuesday, 4 January 2005.*»), Small caps, Framed (like `\fbox`),
Margin note (like `\marginpar`), Title (between two rules, like `\maketitle`), Section
(«§ 4 January 2005») and Roman (IV · JANUARY · MMV). The others: Classic, Minimal, Journal,
Block, Leaf, Stamp, Typewriter and Heading. The settings always show them with the same date,
4 January 2005, so you compare designs, not days. Each date is inserted as one picture, drawn
once when you tap; weekday and month names are always in English.

Options: weekday on or off, day/month/year order, month as a name or a number (every design
follows it: 04/01/2005, IV · I · MMV, 01/2005 on the leaf), separator, two- or four-digit year, leading
zero, size XS to XL, the spot on the page, and whether the date
is lassoed right after inserting so you can drag it somewhere else. The lasso is only kept when it
holds the date alone, so older ink in that corner never gets dragged along.

To choose the spot, tap «Choose on the page» in Settings. The panel gives way to the note with a
dashed box the size of the date. Drag it where the date should go and tap «Done». The box is
drawn natively, as thin dashed strips, so it follows the pen without redrawing the screen.

The Settings panel fits on one screen, on a Manta as well as a Nomad.

Tapping the button again on a page that already has today's date writes nothing. If you erase
a date, Ink Date notices the next time the calendar opens and removes that date's keyword, so the
calendar never offers a day that is gone. Keywords belong to their page, so they move with it
when pages are inserted or moved.


You can keep four styles, numbered 1 to 4, and switch between them at the top of Settings. Every
note remembers which one it uses, and a note you never set up uses style 1. A note can also have
a style of its own: pick "This note", adjust it, and that style stays with that notebook only,
so a planner and a lab logbook can each have their own date. "Copy to…" copies the style you are
looking at over another one, in either direction, so a style you tuned for one note can become
style 4 for all of them, or the other way round. A note is recognised by the ID the Supernote
writes at the start of the file, so it keeps its style when you rename or move it; only those
first few hundred bytes are read, and the styles are kept in a small file in the plugin's own
folder, never in your notes. "Date button" and "Select after inserting" apply to every style.

## Dates as keywords

Every inserted date also gets a keyword such as `2026-12-15` on its page. The keyword is not
written when the date goes in: changing the file of the open note makes the tablet reload it
(a full-screen refresh), so the insert only hands the note the picture. The keyword is written
the next time the calendar opens, with one reload while the calendar is on screen. The calendar
reads those keywords along with the page creation days, and Inkdex uses them to leave pages that
already carry a date alone when it dates a PDF.
They also show up in the tablet's own keyword search.

## Build

Requirements are the same as any Supernote plugin (Node 18+, JDK 17, Android SDK).

```bash
npm install
bash buildPlugin.sh          # → build/outputs/inkdate.snplg
```

Install: copy `inkdate.snplg` to the `MyStyle` folder on the Supernote, then
Settings > Apps > Plugins > Add plugin.

```
App.tsx / src/            React Native panels and logic
  insert.ts               places the date picture (never writes the note file)
  calendar.ts             writes new date keywords; the calendar's days (creation days + dates)
android/…/inkdateplugin   Kotlin: draws the designs to PNG (DateDesigns.kt) and reads the
                          day each page was created from the .note file (NotePages.kt)
```

Tests: `npm test` (logic and flows with the SDK mocked), `npx tsc --noEmit`, `npx eslint .`.

## Licence

Apache 2.0. The Computer Modern Unicode fonts are under the SIL Open Font License 1.1
(see `CMU-OFL.txt`).
