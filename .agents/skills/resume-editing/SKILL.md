---
name: resume-editing
description: Use for ANY change to Rahul's resumes/CVs — adding roles, editing bullets, regenerating editions, restyling, or fixing resume links on the site. Covers the NUS-CDE-style DOCX/PDF pipeline in scripts/resume, the content JSONs, edition bumps, verification, and the site wiring (siteConfig resumeEdition, pageAgent, resume cards).
version: 1.0.0
---

# Resume editing

All resumes are generated from in-repo content in the **NUS CDE style**
(`scripts/resume/nus_style.py`, default since edition 2026-11; Harvard is still
selectable with `--style harvard`). Eight outputs: 6 one-page role resumes, the
1-page `highlights` best-of, and the 2-page `general` master CV. Every config
declares its own `bodyPt` — 9 on the one-pagers, 8.5 on general — its `detail` (length tier) and `marginIn: 0.5`.
Read each config rather than assuming a size.

## Hard bans

- **Never hand-edit `public/resume/generated/*`** — regenerate from content.
- **Never change the font or the style of an existing résumé on your own.**
  Each style owns its own: `nus` is Arial, `harvard` is Times New Roman, both
  universally available. Adding a style, or switching which one is the default,
  needs explicit user approval — this one got it in Sep 2026, when Rahul made
  his NUS-CDE master CV the ground truth.
- **Never mutate old DOCX files with string replacement** (the pre-2026-09
  approach — its scripts were deleted). Edit the content JSONs instead.
- **Never reorder by "relevance".** Experience/education/leadership sort by
  **end date first**: entries still running come first, ordered by `start`
  descending, then ended entries by `end` descending. An entry is still running
  exactly when it carries no `end` key. Projects sort by most recent activity,
  ongoing first. (Revised 2026-09, replacing a strict `start` sort: under that
  rule People's Association, which ran to Sep 2026, fell below the Abbott
  internship, which ended in June, and that reads as a gap. `entry_order` in
  build_resumes.py and `entryOrder` in server/resumeAssemble.mjs are the same
  rule twice and must agree.)
- **A*STAR, Churp and People's Association lead** (Rahul, 2026-12-28): `lead: true` in
  experience.json sorts them above the date rule, in both builders. Don't mark
  another entry without his say-so.
- **Never split a company's entries.** On top of the date sort (Rahul,
  2026-11-02): entries of the same company sit together whatever their dates,
  in the place of the first-sorted one, so the Abbott internship always prints
  under the Abbott contract it became. A company is
  the `organization` without trailing parentheticals. It is a rule in both
  builders (`group_by_company`, `groupByCompany`), not a per-résumé setting:
  the old `after` key is retired. `verify_resumes.py` fails a DOCX that splits
  one.
- **Never invent facts** — new bullets only rephrase what the user supplied.

## Layout invariants

Shared by both styles: A4; one contact line (5 items, 5 live hyperlinks
including `tel:` — must stay on ONE line; since 8 Nov 2026 the portfolio and
GitHub links print as "Portfolio" and "GitHub", which is what makes room for
profile.json's `availability`, "Expected Start Date: Jun 2027", in bold: `nus`
closes the contact line with it, 488pt of 523pt at 8.5pt, while `harvard`'s
9.5pt Times line has no room and gives it a centered line of its own); 1–3
bullets per entry and 4 where the material earns it (People's Association on
the two architecture résumés — buy the room by dropping a project, not by
cutting a bullet), action verb first, in the master CV's tense (past for
finished work, which since Nov 2026 includes the running STMicro role); literal "• " bullets with a hanging indent (ATS-safe,
deliberate, and the one place both styles depart from their source).
Since 2026-11-29, nus joins one company's neighbouring entries with a
progression timeline in the left margin: a node beside each title, a ring while
the entry runs and a filled dot once it has ended, joined by a grey rail (shapes
anchored to the paragraphs; no text moves, no line is added; the canonical build
counts their lines with Node through `scripts/resume/measure_lines.mjs`; see
CLAUDE.md's Ordering policy). The one-pagers print projects one line each,
`"render": "cv-inline"`, as the master CV does.

`nus_style.py` (default): Arial; 0.5" margins all round (0.667" top and
bottom until the 2 Nov 2026 master CV); a
right-aligned 19.5pt caps name over an 8.5pt right-aligned contact line joined
by NBSP pipes; 9.5pt caps section headers under a full-width
`thinThickSmallGap` rule; one bold line per entry with right-flush dates —
`Role, Organization` everywhere except national service, which prints
`Organization, Role` (the Nov 2026 master CV; leadership used to flip too and no
longer does), education taking a second
bold line for the degree; a blank body-size line between entries and before each
section header; skills lines are unlabelled prose, also as the source has them.

`harvard_style.py`: Times New Roman; 0.7" sides; a centered 16pt bold name over
a centered 9.5pt contact line; uppercase letterspaced section headers with a
full-width rule; two-line entries (bold org + right-aligned location, italic
role + right-aligned dates via a right tab at content width), projects on one.

## Pipeline

```
python scripts/resume/build_resumes.py --edition <YYYY-MM>   # DOCX
powershell -File scripts/resume/export-pdf.ps1 -Edition <YYYY-MM>  # PDF (Word COM)
python scripts/resume/verify_resumes.py --edition <YYYY-MM>  # must exit 0
```

Content: pools in `scripts/resume/content/{education,experience,research,projects,leadership,national-service,skills}.json`
(one per section type; profile.json's `summary` feeds general's SUMMARY section)
(bullet text supports per-slug overrides via the `text` map); per-resume
selection in `content/resumes/<slug>.json` (`pages`, optional `bodyPt`,
`marginIn` side margin in inches — 0.5 on all eight in this edition).
Space on a one-pager goes, in Rahul's order (2026-12-10): experience, then
projects, then co-curricular, then National Service. NS carries little weight
in an application, so it prints on general (the master CV) only; when a
one-pager has room, add an experience bullet before a project, a project
before a co-curricular line, and never NS.
Reference templates: `public/resume/template/{nus,harvard}-template-2026.docx`
(rebuild with `--sample`, plus `--style` for the other one). The NUS source
documents live beside them: `NUS Resume - Y3-Y4.docx`, `NUS Guidelines.pdf`,
two CDE examples and the action-verb list.

After verifying, render PDFs to PNG (pdftoppm at 130 dpi; where poppler is not
installed, `uv run --no-project --with pypdfium2` and `page.render(scale=...)`)
into `.impeccable/resume-qa/` and LOOK at every page: dates flush right at one x,
no orphaned entry headers, page counts 1 for every one-pager (incl.
`highlights`) and 2 for general.

**No Windows?** Export with `python scripts/resume/export_pdf_libreoffice.py
--edition <YYYY-MM>`, never a bare `soffice --convert-to pdf` (nor
`soffice` by any other wrapper; `export-pdf.ps1 -UseLibreOffice` now runs this
script). For the nus style, LibreOffice
matches Word once two things are fixed, and the script enforces both (Harvard
output has not been measured against Word this way):

- **The real fonts.** Measured on the eight Word-exported 2026-11 PDFs (Sep
  2026): with Microsoft's core-fonts Arial installed (`arial32.exe`, unpacked
  with `cabextract`; SHA-256
  `85297a4d146e9c87ac6f74822734bdee5f4b2a722d7eaa584b7f2cbf76f478f6`),
  LibreOffice gave the same page count, the same number of lines and the
  identical text on every line for all eight, with the last line of each page
  within about 1.5pt of Word's, and embedded `ArialMT`. Without it, fontconfig
  substitutes Liberation Sans, which is metric-compatible but is what the PDF
  then embeds. The script refuses to run unless every font the document uses
  resolves to itself (a Harvard edition needs the real Times New Roman too).
- **The section rule.** LibreOffice draws the NUS rule, a `thinThickSmallGap`
  bottom border, upside down: a hairline over the bar, where Word and
  `server/resumeStyles.mjs` draw the bar over the hairline. The script converts
  a copy whose border reads `thickThinSmallGap`, which LibreOffice draws the
  Word way in the same band, and every word stays where it was; the DOCX that
  ships is never touched. What remains is a slightly heavier rule (2.25/0.75pt
  against Word's 2.16/0.72pt) that stops at the margins, where Word's runs
  about 1.5pt past each.

Headless `soffice` also needs the `libreoffice-writer` package, not just the
core, or every DOCX fails with "source file could not be loaded". Word remains
the reference: re-run `export-pdf.ps1` on Windows when one is available, and
before an employer sees any document that lands within a line of its page end.
Edition 2026-12 was exported this way on 2026-11-08 and re-exported through
Word on 2026-11-13.

Full edition-bump checklist (archiving, siteConfig, pageAgent): see
[CLAUDE.md](../../../CLAUDE.md).

## On-demand builds (agents and the builder window)

Custom résumés are rendered by `server/resumeRender.mjs` and
`server/resumeStyles.mjs` (pdfkit, Standard-14 Helvetica for nus, Times for
harvard) through `api/resume.mjs` and the `build_resume` MCP tool — the Python +
Word pipeline above still owns the eight canonical editions. The builder lays
out exactly as Word does (measured unkerned, breaks after hyphens, lines 1.15x
the size, pages split only where Word's widow and orphan control would split
them, headings never over their dates); on Windows with Word,
`npm run resume:word-parity` opens its DOCX for 19 specs in Word and compares
every paragraph's lines and page. Run it after changing either file. The instructions
agents receive live in `server/resumeGuide.mjs`; that file is the single source,
so change it there rather than restating the rules. Its load-bearing rule:
callers select block ids and can never supply bullet text, because these
documents reach employers unsupervised.

## Checking

`npm run resume:lint` after any content-pool edit. It prints two things: what
the block pool looks like (which opening verbs it leans on, per section; which
sentence shape repeats; tense that disagrees with an entry's own dates; which
bullets have no `deep` variant), then the report an agent would get for each of
the eight canonical resumes. Exit code is 0 unless a structural error fires -
repetition is a judgement call about approved material, not a build failure.

The same engine (`server/resumeCheck.mjs`) answers the `check_resume` MCP tool
and rides along on `build_resume`. It is deterministic and rule-based: no model,
no score, no verdict, just counts and the block ids each finding sits on.

Two rules of its own, and they are the same prohibition as everywhere else here:

- **Never write or reword a bullet to improve a count.** The lint tells you
  where the pool repeats itself; the fix is still prose only Rahul can approve,
  and only ever a rephrasing of something already attested.
- **A low quantified count is never permission to add a number.** The checker
  deliberately reports which digits it rejected (`GPT-4`, `Route 53`, `3D`,
  bare years) so a thin count is understood rather than answered.

Editing bullet text changes the shipped documents, so it needs the full edition
rebuild above - Windows and Word - not just a lint that comes back quieter.

## Alternative phrasings

A bullet can carry `phrasings`: other sentences saying the same fact, so a resume
that is right on the evidence is not marked down for wording it cannot change.
They are a sibling key, never inside `text`, so Word never sees them and adding
one changes no shipped document.

`npm run resume:lint -- --phrasings` prints every alternative beside the
sentence it replaces, with the file to edit. `npm run resume:lint` and `npm test`
run the attestation guard over every committed phrasing. It checks that every proper noun and number is already in
that bullet's own approved text, that the measurements and product-numbers match
exactly, that it fits at every legal typography, that it earns its place, and
that its opening verb holds the same ownership rank as the original
(`content/ownership.json`).

What the guard does NOT catch: recombination (every word attested, arranged to
assert something no source does), modality ("targets replacing" becoming
"replaced" keeps the verb and turns a plan into a result), and implicature. A
sentence can pass every rule and still be wrong. Read them.

## Fit

Length tiers come first (Nov 2026). Every bullet can carry `short` (1 line),
`standard` (≤ 2 lines), `full` (the master CV's sentence) and `deep`, budgets
measured at nus 10pt 0.5in, or at the largest size an entry's heading holds its
dates at (STMicro 10pt, both Abbott entries 9.5pt: no build prints them larger;
`referenceBodyPt`). The one-pagers print `standard` (`detail` in each
config) and `general` prints `full`. A one-pager that overflows takes the
JS short-first fit's choices: the weakest bullets' `short` wordings, written into
its config per bullet as `{"id": ..., "tier": "short"}` because the Python
builder runs no fit, and a bullet pinned at a tier is left alone (highlights pins
`sr-reproduction` at standard to keep its 0.78 dB outcome). Tier texts are
Rahul's approved wordings only: `tests/resume-tier-content.test.ts` refuses one
over budget or naming a claim its entry does not make. Bullets still lacking a
2-line wording are named by `tierFallbacks` and P4 `standard-coverage`.

Then the overflow trim ladder, in order: drop coursework bullet → reduce 3-bullet
entries to 2 → drop least-relevant project → then typography, which belongs to
the style. `nus` holds its 0.5" margins and steps the body 10.5/10/9.5/9/**8.5pt**
(8.5 is what the two-page master CV needs); `harvard` steps 10.5→10pt and then
margins 0.7→0.6→0.5". Never below the style's own floor. **The one-pagers cannot
go above 9pt** while their entry headings stay as they are: STMicro's runs into
its date at 9.5pt and both Abbott headings at 10pt (Rahul kept 9pt, 2026-11-13).

Fit truth is the pypdf page count of the exported PDF, never an estimate. The JS
renderer models Word closely enough to pick the right rung — its numbers come
from the font's own hhea table and from glyph positions measured out of Word
output — but it is a model. Two one-pagers were a rung optimistic until the
section-header rule's 3.75pt band was measured and put in. **Always export and
count.** Since 2026-11-13 the model measures each heading against its date and
skips a rung where one would wrap (at 9.5pt STMicro's heading runs into "Aug
2026 – Present"), and `verify_resumes.py` fails a heading date glued to its text
or split across two lines.
