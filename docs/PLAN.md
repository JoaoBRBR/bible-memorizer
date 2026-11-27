# Memorizer: Product Plan

A Bible memorization PWA (web, mobile, desktop). Offline first, local data, no accounts.
Primarily for personal use, shareable with friends.

## Decisions so far

- **Stack:** TypeScript, React + Vite, vite-plugin-pwa, Tailwind, Zustand, Dexie (IndexedDB), ts-fsrs, Framer Motion, Vitest + Playwright. Hosted as static files (GitHub Pages).
- **Translations (bundled, public domain or free):**
  - English: KJV, WEB, ASV
  - Portuguese: Almeida Corrigida 1898, Tradução Brasileira 1917, Bíblia Livre (CC-BY, needs attribution)
  - ARA and other licensed texts are **not** bundled. Users can paste them as custom text (stays on their device, never shared by us).
  - Translations are plug-in data files so more can be added later without code changes.
- **No accounts, no backend.** Data portability is through JSON export/import.
- **No speech recognition in v1.**
- **No social or sharing features** (image cards, groups, devotionals are out of scope).

## Core concept: everything is a "Memory"

A **Memory** is what the user is memorizing. It is made of ordered **Chunks**, and each chunk is made of ordered **Segments** (usually one verse, or one pasted paragraph).

```
Memory  "Sermon on the Mount"           (Matthew 5-7)
 ├─ Chunk "Beatitudes"                  (5:3-12)
 │   ├─ Segment 5:3   [ARC]
 │   ├─ Segment 5:4   [ARC]
 │   └─ Segment 5:5   [ARA, edited ✎]
 ├─ Chunk "Salt and light"              (5:13-16)
 └─ ...
```

**Segment** fields:
- `text`: the current text
- `source`: translation id, reference, and original text (kept so an edit can be diffed or reverted)
- `edited`: derived (text differs from source) and shown as a small icon
- `kind`: `bible` or `custom` (prayers, pasted text)
- `reference`: optional (custom text may have none)

Review scheduling (FSRS) is tracked **per segment**, plus a roll-up per chunk and per memory. Games work on any chunk or memory.

## Creating a memory ("New memory")

1. Pick the scope: **single verse**, **verse range**, **chapter**, **multiple chapters**, or **custom text**.
2. Pick the base translation.
3. Chunking:
   - **Manual:** the user adds titles and boundaries, and can merge, split and reorder.
   - **Automatic (default):**
     - If the translation data has section headings, use them.
     - Otherwise group by sentence or paragraph boundaries, aiming for roughly 3-6 verses per chunk.
     - The user can always adjust the result.
4. Optional: per-segment translation override and text editing (the collage).

## Features

### Content
- Bible browser and quick jump ("Mt 5:3").
- Collage: mix translations per segment, edit any text, show an "edited" icon.
- Custom text with user-defined segments (prayers, notes).
- Collections, tags, and folders.
- Revert an edited segment to its source.

### Games (v1 first, then later)
1. **First letters:** show initials only ("B p e n e..."), reveal on tap.
2. **Type it:** type the text from memory, with fuzzy scoring and per-word feedback.
3. **Progressive blanks (proposed third game):** a rising percentage of words is hidden over rounds. It reuses the first-letter and type-it logic, and works well for chunk learning.

Later: word order, match reference to text, "what comes next", timed and streak challenges.

Optional: **reference practice** (book, chapter and verse recall), which is not a focus.

### Write mode (desktop focus)
- A distraction-free typing screen: type a passage, with live WPM and accuracy.
- Options: see the text while typing (copy practice), hide the text (recall), or first-letter hints.
- Per-session stats and history, so typing speed and memorization are tracked together.

### Review system
- FSRS scheduling per segment.
- Daily queue ("due today").
- Modes: due today, weakest first, cram (before an event), chunk focus.
- Grading: manual (Again/Hard/Good/Easy) and automatic from game results.
- Reminders: push notifications where supported (installed PWA on iOS).

### Motivation
- Streaks, daily goal, calendar heatmap.
- Stats: segments learned, retention, time spent, typing WPM.

### Platform
- Light and dark theme, adjustable font size.
- UI languages: English and Portuguese.
- Offline first, installable.
- **JSON export/import** of the whole library and progress. This is the sync story between desktop and mobile and also the backup against iOS storage clearing.
  - Import needs a merge strategy (by memory id and last-modified time), not only a full replace.
  - Later option: save/load directly to a file on desktop (File System Access API).

## Roadmap

### MVP
- Scaffold, PWA install, deploy pipeline.
- Bible data loader and 6 bundled translations.
- Browser and quick jump.
- New memory: verse, range, chapters, manual and automatic chunks.
- Segment editing with the "edited" icon.
- Games: first letters, type it.
- FSRS review queue (per segment).
- JSON export/import.

### v1
- Progressive blanks game.
- Write mode with WPM tracking.
- Custom text and prayers.
- Collections and tags.
- Streaks and stats.
- Notifications.
- Portuguese UI.

### Later
- Word order, match, and quiz games.
- Reference practice.
- File-based sync on desktop.
- Play Store wrapper.

## Open questions
- Where to source clean data for each translation, and does it include section headings? (Needed for automatic chunking.)
- Merge rules for JSON import when the same memory was changed on two devices.
- Whether Bíblia Livre's CC-BY attribution should show in-app or only on an About screen.
