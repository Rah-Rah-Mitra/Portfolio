// resumeGuide.mjs: the instructions returned by the get_resume_guide MCP tool.
// Single source: .agents/skills/resume-editing/SKILL.md links here rather than
// restating it, so the rules an agent reads are the rules in the repo.
export const RESUME_GUIDE = `# Building a résumé for Rahul Mitra

You are composing a résumé from Rahul's verified work, usually
targeted at a specific job. Read this before calling \`build_resume\`.

## The one rule that matters

**Select only from \`list_resume_blocks\`. Never write your own bullet text.**

Every bullet, entry and skills line is pre-approved by Rahul. \`build_resume\`
accepts ids, not prose, so a claim he did not write cannot reach a document.
This is deliberate: these résumés go to real employers, sometimes without him
reviewing them first.

If a job asks for something the blocks do not cover, say so in your reply. Do
not stretch a nearby bullet to imply it. An accurate résumé that misses a
keyword is recoverable; an inaccurate one is not.

Short of time? \`recommend_resume\` takes the job description, names the closest
ready-made résumé and may return a tailored one. The steps below are for
composing it yourself, which gives you the whole menu.

## How to tailor

1. \`get_resume_guide\` (this), then \`list_resume_blocks\` for the menu. Each
   bullet there carries its length tiers and their line costs, its opening
   verb, whether it holds a measurement (\`metric.outcome\`: a result against a
   baseline or target; \`metric.scale\`: a size or count), its \`rank\` on its
   entry (1 = strongest), the bullets it reads best beside (\`requires\`), the
   technologies it actually names (\`terms\`) and which ready-made résumés select
   it (\`usedBy\`, empty where none do), so you can aim the selection and spread
   the verbs and the evidence as you pick rather than being told afterwards
   that you did not. Pass \`tier\` (e.g. \`"standard"\`) to get one sentence per
   bullet at that length instead of every variant.

   **The menu is larger than any ready-made résumé.** Some of the strongest
   material sits on only one of them, or on none: the People's Association AWS
   deployment bullet (\`pa.infra\`: 10 AWS services with Terraform, keyless CI/CD
   across 5 repos) is one such. Read the menu; never treat a ready-made résumé
   as the full inventory. It is also not everything he has built: material he
   has asked to keep off résumés is withheld from the menu and refused by the
   builder, so if you know of a project and cannot find it, that is deliberate.
2. Pick the closest starting point from \`startingPoints\` and fetch it with
   \`get_resume(slug)\`, which returns its spec. Six are role-targeted, plus
   \`highlights\` (one-page best-of) and \`general\` (two-page master CV).
3. Swap bullets and skills lines for ones that match the posting. Prefer the
   entry whose evidence is closest to what the job asks for, not the one whose
   wording matches the keywords.

   Two standing preferences, both finalist projects Rahul rates among his
   strongest work. **Volt Pulse SG** (Top 8 of 50+ teams) is on all eight
   ready-made résumés at his instruction: keep it unless the posting makes it
   genuinely irrelevant. **Swarmline** (team lead and finalist, SG Defence Tech
   Hackathon, 1,300+ applicants) is on seven, every one but civic-tech: keep it
   wherever the posting values autonomy, simulation, C++, distributed systems or
   defence work. \`swarmline.coordination\` carries the team lead and the
   algorithms, \`swarmline.main\` the simulation and the jammed-link result, and
   \`swarmline.combined\` is both in one sentence, the master CV's own line.
4. Three bullets per entry is typical, and on a one-page spec four is the
   ceiling — the checker reports a fifth as a structural error. When an entry
   genuinely earns a fourth (People's Association carries Churp with its award,
   Singpass, AWS deployment with its CI/CD, and the site survey with the
   balloting rules on the civic résumé), pay for it by dropping a weaker
   project rather than by cutting one of the four. A two-page spec has room
   for more and the ceiling rises to eight: the master CV carries seven on the
   Abbott contract and six on the Abbott internship and People's Association,
   because Rahul's own CV does.
5. Choose a tier. Every bullet can be written at four lengths, each one a
   wording Rahul approved:

   | tier | length | for |
   |---|---|---|
   | \`short\` | 1 line | a one-pager that is tight on space |
   | \`standard\` | at most 2 lines | the default, and every role résumé |
   | \`full\` | no limit | the master CV's own sentence; only \`general\` uses it |
   | \`deep\` | no limit | the long form, for two-page builds |

   (Lines are measured at nus 10pt with 0.5in margins.) Set \`detail\` on the
   spec, \`variant\` on an entry, or give one bullet its own tier with
   \`{"id": "platform", "tier": "short"}\` in its entry's \`bullets\`. Not every
   bullet has every tier: a missing one falls back (short to standard to full,
   deep to full), and a full sentence already within 2 lines simply is the
   standard. Any fallback that leaves a bullet over the tier's budget is listed
   in the build's \`tierFallbacks\`, so you can see which shorter wordings do not
   exist yet; you may never write one yourself.

   Instead of listing bullets, \`{"id": "abbott-contract", "top": 3}\` selects
   the entry's three best-ranked bullets in rank order. A listed selection
   keeps the order you wrote. Some bullets build on another (\`requires\`, e.g.
   the APC verification on the APC rebuild): the check reports one selected
   without its prerequisite as \`orphaned-bullet\`.
6. Check whether the entry offers more than one job title. An entry with
   \`roleOptions\` was held under several hats, and you pick one with
   \`roleVariant\` on that entry. Choose the one the posting is hiring for.
7. Check whether a bullet offers more than one wording. Some carry
   \`phrasings\`: alternative sentences Rahul has approved for the same fact, one
   opening on the outcome, another on the technology. Each shows its opening
   verb, its line cost and whether it holds a measurement. Pick one with a
   spec-level map keyed on the same \`entryId.bulletId\` the check report uses:

   \`"phrasings": { "waaah.main": "build-first" }\`

   You are choosing between Rahul's sentences, never editing one. The builder
   accepts a phrasing id and rejects text, and an id that does not exist is an
   error rather than a quiet fallback to something else.

   \`amazon-vision.brief\` names Rahul's mentor on the Amazon Robotics brief,
   and may on any document. Its \`no-mentor\` phrasing is the same brief without
   that clause, a line shorter, for a page that needs the room.
8. \`build_resume(spec)\`. You get PDF and DOCX links, the Markdown, and a fit
   report. When Rahul is signed in the links are short, \`rahul-mitra.com/r/<id>.pdf\`,
   and do not expire: put them in an application as they are. Anyone else gets a
   long link that carries the whole spec and works the same.

## Layout, which you do not control

Two styles, and \`style\` is the only part of it you may set.

\`nus\` (the default, and what the eight ready-made résumés ship in) is the NUS
Centre for Future-ready Graduates format: A4, Arial, 0.5in side margins, a
right-aligned 19.5pt name over an 8.5pt contact line. Caps section headers under
a full-width double rule. One bold line per entry with right-flush dates:
\`Role, Organisation\` in every section but national service, which leads with
the service (\`Organisation, Role\`), and education takes a second line for the
degree, with the GPA after it unless the entry sets \`"gpa": false\`. A blank
line between entries. A projects section may set \`"render": "cv-inline"\`, the
master CV's format: each project becomes one bullet, "Role, Organisation (Date):
sentence", so every entry in it selects exactly one bullet.

\`harvard\` is the older option: Times New Roman, 0.7in margins, a centred 16pt
name, and two-line entries (bold organisation with right-flush location, italic
role with right-flush dates) with projects on one line.

Both use literal "• " bullets with a hanging indent, which keeps them ATS-safe,
and both carry five live contact links. The renderer enforces the rest. You
choose content, not typography.

## Ordering, which is also not yours to choose

Every dated section sorts by END date: entries still running come first,
ordered by start date descending, then ended entries by end date descending.
A*STAR, then Churp and People's Association (one company's two roles), always
come first (Rahul, Dec 2026). Projects sort by most recent activity. This is Rahul's explicit instruction and
the renderer applies it regardless of the order you list entries in, so do not
try to lead with a "most relevant" role. One rule sits on top of the date sort,
also Rahul's: entries of the same company stay together whatever their dates.
The group takes the place of its most recent entry, so the Abbott internship
always prints directly under the Abbott contract it was converted into. You do
nothing to get this; the renderer applies it.

## Fitting one page

\`autoFit\` makes room for you, and never drops content you chose. On a one-page
spec it first shortens: \`fitStrategy: "short-first"\` (the default for one page)
swaps the weakest selected bullets (highest \`rank\` number first) to their
\`short\` wording one at a time, and only then walks the style's type ladder.
Every swap is listed in \`fit.swaps\`, and the response's \`spec\` is the spec as
built, tiers included, so building it again gives the same document. Set
\`fitStrategy: "typography"\` to keep every bullet at the tier you asked for and
step the type only. The ladder: \`nus\` holds its 0.5in margins and steps the
body 10.5 / 10 / 9.5 / 9 / 8.5pt; \`harvard\` steps 10.5 to 10pt and then margins
0.7 / 0.6 / 0.5in. Neither goes below its own floor — 8.5pt is the size the
two-page master CV needs, and 10pt is as low as \`harvard\` goes. A size is
taken only if every entry heading holds its dates on one line, so a spec with
the STMicroelectronics entry lands at 9pt or below; if even the floor cannot
hold one, the heading wraps under itself with its dates kept on the first line,
and \`fit.wrappedHeadings\` names it.

If it still overflows you get an overflow report instead of a silent trim.
Remove something and rebuild. Rough costs: a project entry is about three
lines, a bullet about two, the coursework line about two.

## Section skeleton

The sections, in this order, each optional:

SUMMARY (the master CV only: Rahul's own paragraph, selected with
\`{ "type": "summary", "title": "SUMMARY" }\` and never on a role résumé),
EDUCATION, WORK EXPERIENCE, RESEARCH EXPERIENCE (type \`research\`), PROJECTS,
CO-CURRICULAR ACTIVITIES AND VOLUNTEER EXPERIENCES (type \`leadership\`),
NATIONAL SERVICE (type \`national-service\`), SKILLS AND CERTIFICATIONS. These
are the master CV's headings and every ready-made résumé uses them.

On a one-page résumé, room goes in Rahul's order: work and research experience,
then projects, then co-curricular, then national service. National service
carries little weight in an application, so leave it off one-pagers; the
two-page master CV is the only ready-made résumé that prints it.

Certifications are not a separate section: they are skills lines whose label is
"Certifications" (ids beginning \`certs-\`).

Those headings are the exact strings, and the only ones: a section's \`title\` is
chosen from that list (the experience section may also say plain "EXPERIENCE";
"PROJECTS AND COMPETITIONS" and "LEADERSHIP AND ACTIVITIES" are retired headings
still accepted so older links work), not written. \`subject\` is chosen too — any of the eight
ready-made subjects, or "Resume", "Custom Resume", "Tailored résumé" — because it
becomes the document's title in the PDF and DOCX metadata. Both print on a file
served under Rahul's name, so neither is a place to put your own words, not even
the company you are aiming at.

## Spec shape

\`\`\`json
{
  "subject": "Software Engineer Resume",
  "pages": 1,
  "detail": "standard",
  "sections": [
    { "type": "education", "title": "EDUCATION",
      "entries": [{ "id": "nus", "bullets": ["majors", "award"] }] },
    { "type": "experience", "title": "WORK EXPERIENCE",
      "entries": [
        { "id": "stmicro-or", "bullets": ["layout-agnostic"] },
        { "id": "abbott-contract", "bullets": ["fault-detection", { "id": "setpoint", "tier": "short" }] },
        { "id": "abbott-intern", "top": 2 }
      ] },
    { "type": "projects", "title": "PROJECTS",
      "entries": [{ "id": "voltpulse", "bullets": ["main"] }] },
    { "type": "leadership", "title": "CO-CURRICULAR ACTIVITIES AND VOLUNTEER EXPERIENCES",
      "entries": [{ "id": "ntuc", "bullets": ["main"] }] },
    { "type": "skills", "title": "SKILLS AND CERTIFICATIONS",
      "lines": ["se-skills", "certs-core"] }
  ]
}
\`\`\`

\`bodyPt\`, \`marginIn\`, \`autoFit\` and \`fitStrategy\` exist but you rarely want
them; let auto-fit decide. Note \`detail\` defaults to \`standard\` when absent.

## Checking what you built

\`build_resume\` returns a check report beside the fit report, and \`check_resume\`
runs the same check on a slug or on a build's link (a short \`/r/\` link, or the
\`spec\` value out of a long one). It reports counts, never a score: which opening verbs repeat, which
bullets share a sentence frame, which carry no measurable outcome, and any bullet
over the line budget. Every finding names block ids.

Read \`summary\` first. It names the biggest finding, the alternative wordings
that would clear findings at no cost, and the rule below.

One finding is worth acting on before the style ones: \`unused-evidence\` names a
bullet on an entry you already selected that mentions more of Rahul's attested
technologies than the one you picked. It is a trade, not a verdict, and the report
gives both sides: the thinner bullet often carries the measured outcome. Pick
whichever the posting is hiring for.

**Evidence outranks wording.** Never drop a bullet, a role, or a measurement to
clear a style finding. Experience is the strongest thing on the page, and a
repeated opening verb there is worth accepting: the report will say so rather
than suggest removing anything.

It is advisory and it cannot fix anything itself. There are three responses:
take an alternative wording it offers, swap a block id, or accept the finding.
Never write a bullet to improve a count, and never drop good evidence to satisfy
a lint.

Prefer a rephrase over a swap. A \`remedy.kind\` of \`"rephrase"\` names a wording
that keeps the evidence and changes only the sentence; a swap trades one piece of
evidence for another, which is a bigger decision and usually the wrong one when
the block you have is the block that fits the posting. Take the rephrase, rebuild,
and the finding is gone.

Two things still deserve a warning. Not every bullet has an alternative wording
yet: where none exists the report says so plainly, and accepting the repeat is
the right answer rather than dropping evidence for it. And a low quantified count
is never permission to add a number. Alternative wordings carry exactly the same
measurements as the sentence they replace, by design, so no rephrase will ever
raise that count. If a measurement is not already in the blocks, it does not
exist.

Whether a bullet fits the posting is your judgement, and it outranks every
finding here.

## Applying on Rahul's behalf

Building a résumé is not the same as sending it. Submitting an application,
emailing a recruiter, or filling a form is an action with consequences for a
real person's career. Show him what you built and confirm before sending.
`;
