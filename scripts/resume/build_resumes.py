"""Build resume DOCX files from scripts/resume/content/*.json.

Usage:
    python scripts/resume/build_resumes.py --edition 2026-09 [--slug software-engineer] [--style nus|harvard] [--sample]

Outputs public/resume/generated/rahul-mitra-<slug>-<edition>.docx (one per
config in content/resumes/). --sample renders a placeholder template to
public/resume/template/<style>-template-2026.docx instead.

Two styles, both in this directory and both exposing the same ten names:
nus_style (the NUS CDE format, default since edition 2026-11) and
harvard_style. The eight canonical resumes ship in the default style; the
other one is an option, and the per-config bodyPt/marginIn are tuned for the
default, so --style harvard is a best-effort escape hatch rather than a second
shipped set. The on-demand renderer (server/resumeRender.mjs) auto-fits per
style, so it is correct in either.

Ordering policy (deliberate, user-mandated, revised 2026-09): experience,
education and leadership sort by END date first - entries still running come
first, ordered by `start` descending, then ended entries by `end` descending.
An entry is "still running" exactly when it carries no `end` key. Projects sort
by `sort` (most recent activity) descending, `0000-00` pins an entry last.

This replaced a strict `start` sort. Under that rule People's Association
(Sep 2025 - Sep 2026) fell below the Abbott internship (Jan 2026 - Jun 2026)
even though it finished nine months later, which reads as a gap.

One rule on top of the date sort (user-mandated, 2026-11-02): entries of the
same company sit together whatever their dates. The group takes the place of
its first-sorted entry and keeps the date order inside it, so the Abbott
internship prints directly under the Abbott contract it was converted into,
above People's Association. `company` says which entries are one company. It
replaced a per-selection `after` key that only general carried. Projects have
no employer and are never grouped.

Section types and their pools (server/resumeAssemble.mjs ENTRY_SECTION_TYPES is
the same list): education, experience, research, projects, leadership and
national-service each read content/<type>.json; skills reads skills.json, and
summary prints profile.json's paragraph. A projects section with
"render": "cv-inline" prints each project as one bullet, "Role, Organization
(Date): text", the master CV's format. server/resumeAssemble.mjs mirrors all of
this and has to agree, or the canonical PDFs and every custom build differ.
"""
import argparse
import json
import re
from pathlib import Path

from docx import Document

import harvard_style
import nus_style

STYLES = {"nus": nus_style, "harvard": harvard_style}
DEFAULT_STYLE = "nus"

ROOT = Path(__file__).resolve().parents[2]
CONTENT = Path(__file__).resolve().parent / "content"
GENERATED = ROOT / "public" / "resume" / "generated"
TEMPLATE_DIR = ROOT / "public" / "resume" / "template"


def load(name):
    with open(CONTENT / name, encoding="utf-8") as f:
        return json.load(f)


def entry_role(entry, selection):
    role = entry.get("role")
    if not isinstance(role, dict):
        return role
    key = selection.get("roleVariant", "default")
    if key not in role:
        raise SystemExit(f"unknown role option {key!r} on {entry['id']}")
    return role[key]



def entry_order(entry):
    """Sort key for a dated entry: running entries above ended ones.

    Returns (lead, running, key) and is used with reverse=True, so running
    entries (1) sort above ended entries (0), and an entry marked `lead` above
    both: A*STAR, Churp and People's Association (Rahul, 2026-12-28). `end` is an explicit key rather than
    something parsed out of `dateLabel`: dateLabel is display text, and an
    ordering that depends on parsing it breaks silently the first time someone
    writes "Present" a new way.
    """
    end = entry.get("end")
    lead = 1 if entry.get("lead") else 0
    return (lead, 0, end) if end else (lead, 1, entry["start"])


def company(entry):
    """The employer an entry belongs to: its organization without trailing
    parentheticals, so "Abbott Laboratories (Contract)" and "Abbott
    Laboratories (Converted to Contract)" are one company. An entry whose
    organization line does not carry its company names it outright
    (`company`): "Churp (Pro Bono)", from PA's Sparks programme, is People's
    Association. server/resumeAssemble.mjs:company is the same rule."""
    return re.sub(r"(\s*\([^()]*\))+\s*$", "", entry.get("company") or entry["organization"]).strip().lower()


def group_by_company(chosen):
    """Pull each company's entries up under its first, keeping their order."""
    groups = {}
    for c in chosen:
        groups.setdefault(company(c["entry"]), []).append(c)
    return [c for group in groups.values() for c in group]


# Length tiers (server/resumeAssemble.mjs TIERS and TIER_CHAIN, which this has to
# match): a missing tier falls back towards `full`, and at the full step a
# per-resume override (text[slug]) beats text["full"].
DEFAULT_TIER = "standard"
TIER_CHAIN = {"short": ["short", "standard", "full"], "standard": ["standard", "full"],
              "full": ["full"], "deep": ["deep", "full"]}


def bullet_text(bullet, slug, tier=DEFAULT_TIER):
    text = bullet["text"]
    for key in TIER_CHAIN[tier]:
        if key == "full":
            return text.get(slug, text["full"])
        if key in text:
            return text[key]
    return text["full"]


def by_rank(bullets):
    """Strongest first: rank 1 is the strongest; unranked follow in pool order."""
    order = {id(b): i for i, b in enumerate(bullets)}
    return sorted(bullets, key=lambda b: (b.get("rank", float("inf")), order[id(b)]))


def selected_bullets(selection, entry):
    """[(id, tier or None)]: plain ids, {"id", "tier"} objects, or top: N."""
    if selection.get("top") is not None:
        if selection.get("bullets"):
            raise SystemExit(f"{entry['id']} selects both bullets and top")
        return [(b["id"], None) for b in by_rank(entry.get("bullets", []))[:selection["top"]]]
    return [(b, None) if isinstance(b, str) else (b["id"], b.get("tier"))
            for b in selection.get("bullets", [])]


def inline_label(entry, role):
    """"Role, Organization (Date)", the date joining a trailing parenthetical."""
    head = f"{role}, {entry['organization']}" if role else entry["organization"]
    date = entry["dateLabel"]
    return f"{head[:-1]}, {date})" if head.endswith(")") else f"{head} ({date})"


def build_resume(config, pools, profile, edition, style):
    slug = config["slug"]
    detail = config.get("detail", DEFAULT_TIER)
    body_pt = config.get("bodyPt", style.BODY_PT)
    doc = Document()
    width = style.setup_document(doc, body_pt=body_pt, margin_in=config.get("marginIn"))

    style.add_name(doc, profile["name"])
    style.add_contact_line(doc, profile["contact"], profile.get("availability"))

    for i, section in enumerate(config["sections"]):
        style.add_section_header(doc, section["title"], first=(i == 0), body_pt=body_pt)
        if section["type"] == "summary":
            style.add_text(doc, profile["summary"], body_pt=body_pt)
            continue
        if section["type"] == "skills":
            lines = {line["id"]: line for line in pools["skills"]["lines"]}
            for line_id in section["lines"]:
                line = lines[line_id]
                style.add_skill_line(doc, line["label"], line["items"])
            continue

        pool = {e["id"]: e for e in pools[section["type"]]["entries"]}
        for sel in section["entries"]:
            blocked = pool[sel["id"]].get("blocked")
            if blocked:
                raise SystemExit(f"{slug}: {sel['id']} is blocked from resumes - {blocked}")
        chosen = []
        for sel in section["entries"]:
            entry = pool[sel["id"]]
            role = entry_role(entry, sel)
            if role and entry.get("gpa") and sel.get("gpa") is not False:
                role = f"{role} (GPA: {entry['gpa']})"
            if sel.get("date") is False:  # dates already in its bullet
                entry = {**entry, "dateLabel": ""}
            chosen.append({"entry": entry, "bullets": selected_bullets(sel, entry), "role": role,
                           "variant": sel.get("variant")})
        if section["type"] == "projects":
            chosen.sort(key=lambda c: c["entry"]["sort"], reverse=True)
        else:
            chosen.sort(key=lambda c: entry_order(c["entry"]), reverse=True)
            chosen = group_by_company(chosen)
        inline = section.get("render") == "cv-inline"
        # One company's neighbouring entries are joined by the style's
        # progression timeline. Projects are never grouped, so never joined.
        keys = [company(c["entry"]) if section["type"] != "projects" else None for c in chosen]
        linked = [i + 1 < len(chosen) and keys[i] is not None and keys[i] == keys[i + 1]
                  for i in range(len(chosen))]

        for position, c in enumerate(chosen):
            e = c["entry"]
            bullets = {b["id"]: b for b in e.get("bullets", [])}
            if inline:
                if len(c["bullets"]) != 1:
                    raise SystemExit(f"{slug}: cv-inline prints {e['id']} as one bullet; "
                                     f"it selects {len(c['bullets'])}")
                b_id, b_tier = c["bullets"][0]
                text = bullet_text(bullets[b_id], slug, b_tier or c["variant"] or detail)
                style.add_bullet(doc, f"{inline_label(e, c['role'])}: {text}", body_pt=body_pt)
                continue
            above = position > 0 and linked[position - 1]
            below = linked[position]
            # The progression timeline's node: open while the entry runs (no
            # `end`), filled once it has ended (resumeAssemble.mjs agrees).
            node = ("filled" if e.get("end") else "open") if above or below else None
            style.add_entry(doc, width, section["type"], e, c["role"],
                            first=(position == 0), body_pt=body_pt,
                            connect_above=above, connect_below=below, node=node)
            for b_id, b_tier in c["bullets"]:
                style.add_bullet(doc, bullet_text(bullets[b_id], slug, b_tier or c["variant"] or detail),
                                 body_pt=body_pt, connect=linked[position])

    style.finish(doc, body_pt=body_pt, margin_in=config.get("marginIn"))

    props = doc.core_properties
    props.author = profile["name"].title()
    props.last_modified_by = props.author
    props.title = f"{profile['name'].title()} - {config['subject']}"
    props.subject = config["subject"]
    props.keywords = "rahul-mitra.com, " + config["subject"]
    return doc


def build_sample(edition, style):
    """Placeholder-text template kept in-repo as the visual reference."""
    entry = lambda org, role, date: {"organization": org, "location": "City", "dateLabel": date, "role": role}
    doc = Document()
    width = style.setup_document(doc)
    style.add_name(doc, "FIRSTNAME LASTNAME")
    style.add_contact_line(doc, [
        {"text": "+00 0000 0000", "url": "tel:+0000000000"},
        {"text": "email@example.com", "url": "mailto:email@example.com"},
        {"text": "linkedin.com/in/handle", "url": "https://www.linkedin.com/"},
    ])
    style.add_section_header(doc, "EDUCATION", first=True)
    style.add_entry(doc, width, "education",
                    entry("University Name", "Degree Name", "Aug 20XX – May 20XX"), "Degree Name", first=True)
    style.add_bullet(doc, "Honor, award, or thesis line with a quantified outcome.")
    style.add_section_header(doc, "EXPERIENCE")
    style.add_entry(doc, width, "experience",
                    entry("Organisation", "Role Title", "May 20XX – Aug 20XX"), "Role Title", first=True)
    style.add_bullet(doc, "Past-tense action verb + what you did + measurable result.")
    style.add_bullet(doc, "Second bullet; 1–3 bullets per entry, quantify almost everything.")
    style.add_section_header(doc, "LEADERSHIP AND ACTIVITIES")
    style.add_entry(doc, width, "leadership",
                    entry("Organisation", "Role", "Aug 20XX – Present"), "Role", first=True)
    style.add_bullet(doc, "Led a committee of N to deliver X, achieving Y.")
    style.add_section_header(doc, "SKILLS AND CERTIFICATIONS")
    style.add_skill_line(doc, "Technical", "Skill, Skill, Skill")
    style.add_skill_line(doc, "Interests", "Interest, Interest")
    out = TEMPLATE_DIR / f"{style.STYLE}-template-2026.docx"
    out.parent.mkdir(parents=True, exist_ok=True)
    doc.save(out)
    print(f"wrote {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--edition", required=True)
    ap.add_argument("--slug")
    ap.add_argument("--style", choices=sorted(STYLES), default=DEFAULT_STYLE)
    ap.add_argument("--sample", action="store_true")
    args = ap.parse_args()
    style = STYLES[args.style]

    if args.sample:
        build_sample(args.edition, style)
        return

    profile = load("profile.json")
    pools = {
        "education": load("education.json"),
        "experience": load("experience.json"),
        "research": load("research.json"),
        "projects": load("projects.json"),
        "leadership": load("leadership.json"),
        "national-service": load("national-service.json"),
        "skills": load("skills.json"),
    }
    configs = sorted((CONTENT / "resumes").glob("*.json"))
    if args.slug:
        configs = [c for c in configs if c.stem == args.slug]
        if not configs:
            raise SystemExit(f"no config for slug {args.slug}")
    GENERATED.mkdir(parents=True, exist_ok=True)
    for path in configs:
        with open(path, encoding="utf-8") as f:
            config = json.load(f)
        doc = build_resume(config, pools, profile, args.edition, style)
        out = GENERATED / f"rahul-mitra-{config['slug']}-{args.edition}.docx"
        doc.save(out)
        print(f"wrote {out.name}")


if __name__ == "__main__":
    main()
