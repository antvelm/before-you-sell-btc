# Conventions for contributors (human or AI)

"Read This Before You Sell Your Bitcoin" is an interactive explainer that goes from
modular arithmetic → RSA → elliptic curves → Bitcoin → quantum computing → post-quantum crypto.

## Hard rules

- **No build step, no runtime dependencies.** Plain HTML, CSS, ES modules. Everything vendored
  under `assets/vendor/` (KaTeX only). Must work when served from a sub-path
  (`antvelm.net/before-you-sell-btc/`), so **all links and imports are relative**.
- **Math libraries are pure ES modules** in `assets/js/lib/`. No DOM access, no globals, so they
  can be imported both by browser widgets and by Node tests. Use `BigInt` for anything
  cryptographic. Readability beats speed: these files are part of the lesson ("view source").
  Each exported function gets a short JSDoc comment that a learner can follow, with a link to the
  spec it implements.
- **Every library function is tested** in `tests/*.test.js` with `node:test` + `node:assert/strict`
  against official test vectors where they exist (NIST, RFC, BIP). Run: `npm test`
  (`node --test tests/`). No test dependencies.
- **Widgets** live in `assets/js/widgets/`, one file per widget, and export
  `mount(element, options)`. They must work with keyboard and touch, honour
  `prefers-reduced-motion`, and never rely on colour alone.
- **Colour code (CSS variables in `assets/css/site.css`)**: classical = `--c-classical` (blue),
  quantum = `--c-quantum` (purple), post-quantum = `--c-pq` (green), danger/broken = `--c-danger`
  (red).
- **Toy crypto warning**: any widget that generates real keys shows "Never use these keys for real
  funds."

## Chapter and lesson anatomy

A chapter is split into short lessons ([BYS-OD-21](docs/decisions/BYS-OD-21_Chapters_Split_Into_Short_Lessons.md)).
Lessons are listed in `assets/js/chapters.js`.

- `chapters/NN-slug/index.html` is the chapter overview, with `<body data-chapter="N">`. It contains:
  - `<section class="tldr">`: three bullets plus "What this means for your BTC"
  - a short intro
  - `<ol class="lesson-list" id="lesson-list"></ol>`, which `site.js` fills
- `chapters/NN-slug/KK-slug.html` is a lesson (5–10 minutes), with `<body data-chapter="N" data-lesson="K">`. In order:
  1. `<h1>` with the lesson title. `site.js` adds the "Chapter N · Lesson K of M" kicker, the lesson dots and prev/next.
  2. The main text with `<figure class="widget" data-widget="name">` mount points.
  3. `<details class="deep-dive"><summary>🔬 Deep dive: …</summary><div class="body">…</div></details>`.
  4. `<section class="takeaway"><h2>You now know</h2><ul>…</ul></section>`.
  5. `<section class="quiz">` with 1–2 questions (markup in `assets/js/site.js`). The lesson is done when the quiz is all correct.
- Asset paths from a lesson are `../../assets/...`. The footer is injected.

### The no-math version

`simple/` holds a second path for readers without the math ([BYS-OD-22](docs/decisions/BYS-OD-22_No_Math_Version_For_Everyone.md)),
listed as `SIMPLE` in `assets/js/chapters.js`. Its pages use `<body data-chapter="simple">` (overview) and
`data-chapter="simple" data-lesson="K"` (parts), with asset paths `../assets/...`. A part follows the lesson anatomy above, except:
**no formulas and no KaTeX**, the deep dive is replaced by an `<aside class="go-deeper">` linking to the matching chapters, and the
quiz has one question. When a fact in Chapter 0 or 13 changes, update it here too.

Math is written as KaTeX: `\( … \)` inline and `\[ … \]` display.

## Voice

Friendly, slightly cheeky expert who never talks down. Readers are curious developers with
high-school algebra. No profanity. Short paragraphs. Show the number before the formula.
Contested questions (e.g. freezing coins) get each side's best argument with sources, and no verdict.
Not financial advice.

## Specs, decisions and tasks

Project records live in `docs/` in the layout of the
[MD Status](https://github.com/antvelm/vscode-md-status) VS Code extension (follow its
`skills/md-status/SKILL.md`):

- `docs/spec/`: `01_Site.md` (the living spec and task board), `02_Deploy.md`
- `docs/decisions/BYS-OD-<n>_<Title>.md`: one decision each (Context / Decision / Consequences / Rejected)
- `docs/tasks/BYS-<n>_<Title>.md`: one task each (Goal / Done when / Checklist / Notes)
- `docs/assessments/`: research

The prefix is `BYS`. Never rename a record, and never reuse an ID. An agent that finishes a task sets
`**Status:** check` with a dated note and never sets `done`. Only the owner sets `done`, `decided`,
`accepted`, `dropped` and `superseded`. When you add a task, also add its line to the Tasks section
of `docs/spec/01_Site.md`.
