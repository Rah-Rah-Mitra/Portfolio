"""NUS CDE resume style -- the default since edition 2026-11.

This is the format the NUS Centre for Future-ready Graduates hands out
(public/resume/template/NUS Resume - Y3-Y4.docx, alongside NUS Guidelines.pdf),
as realised in Rahul's master CV. Arial, a right-aligned name, ruled caps
section headers and one-line entries, with a blank body-size line as the only
vertical rhythm.

Every number here was measured out of rahul-mitra-master-cv.docx rather than
chosen: 8.5pt body (w:sz 17), 9.5pt headers, 19.5pt name, 0.5" margins on
all four sides (the 2 Nov 2026 CV; the one before had 0.667" top and bottom),
a thinThickSmallGap rule at w:sz 18, bullets indented to 780 twips. Page size
is the one deliberate change -- A4, because the repo ships to Singapore and
the rest of the pipeline is A4 already.

Two more deliberate departures from the source document:
  - literal "• " bullets instead of a Word numbering list, because the repo's
    ATS-safety rule says the glyph must be in the text (SKILL.md);
  - all five contact items are live links. The source has two, which is an
    artifact of it having been round-tripped through HTML -- the same export
    flattened the skills-line label, which is why that one is NOT bold here
    either: it is the one place the source is unambiguous about its own intent.
"""
import json
import subprocess
from pathlib import Path

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Mm, Pt

from docx_base import add_hyperlink, anchored_shape, blank, bottom_border, content_width, para, right_tab

STYLE = "nus"
FONT = "Arial"
# The starting size for the fit ladder, not the shipped one: every config pins
# its own bodyPt, and MIN_BODY_PT is the floor the source document settled on.
BODY_PT = 10.5
NAME_PT = 19.5
CONTACT_PT = 8.5
HEADER_PT = 9.5
MIN_BODY_PT = 8.5  # the floor the fit ladder may reach in this style

PAGE_WIDTH = Mm(210)
PAGE_HEIGHT = Mm(297)
MARGIN_LR = Inches(0.5)
MARGIN_TOP = Inches(0.5)
MARGIN_BOTTOM = Inches(0.5)

BULLET = "• "
SEP = " | "  # NBSPs so the contact line never breaks at a separator
BULLET_LEFT_IN = 780 / 1440  # w:ind w:left="780": the text column for bullets

# Width of "• " in ems under Arial/Helvetica metrics (bullet 350 + space 278).
# The progression timeline (Rahul, 2026-11-29; design E2 of six drawn through
# Word): when one company's entries sit together (build_resumes.py:
# group_by_company), each one's title gets a node in the left margin -- a ring
# while the entry runs, a dot once it has ended -- and a rail joins them, as
# LinkedIn draws a progression. They are shapes anchored to the paragraphs they
# pass (docx_base.anchored_shape), each with its own stretch of rail, so no text
# moves, no line is added, nothing reads them as text, and Word carries each
# stretch with its paragraph over a page break. A border could not do it: Word
# draws a left border at most 31pt left of the text, and the bullets' text
# starts 33pt in. server/resumeStyles.mjs `timeline` holds the same numbers.
TIMELINE_X = -6.5           # pt: centre of nodes and rail, left of the text column
TIMELINE_COLOR = "808080"
RAIL_W = 0.5                # pt
RAIL_OVERLAP = 0.25         # pt each stretch runs into the next, so no seam shows
NODE_D = 3.2                # pt: a filled node, for an entry that has ended
OPEN_NODE_D = 3.6           # pt: an open node, for one still running, stroked
OPEN_NODE_STROKE = 0.7      # pt
NODE_Y_EM = 0.938 - 0.359   # a title's capitals' middle below its line top: Arial's
                            # (ascender + lineGap)/upem less half its cap height
LINE_EM = 1.15              # Word's single line for Arial, exactly
RAIL_Z, NODE_Z = 251658240, 251700000  # relativeHeight: every rail below every node

# Used as the hanging indent so wrapped lines land under the first line's text
# rather than under the bullet -- the source document gets this from a numbering
# tab stop, which a literal bullet has to reproduce arithmetically.
BULLET_EM = 0.628


def setup_document(doc, body_pt=BODY_PT, margin_in=None):
    """Page geometry + Normal style. Returns the usable content width."""
    section = doc.sections[0]
    section.page_width = PAGE_WIDTH
    section.page_height = PAGE_HEIGHT
    section.left_margin = section.right_margin = Inches(margin_in) if margin_in is not None else MARGIN_LR
    section.top_margin = MARGIN_TOP
    section.bottom_margin = MARGIN_BOTTOM

    style = doc.styles["Normal"]
    style.font.name = FONT
    style.font.size = Pt(body_pt)
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.get_or_add_rFonts()
    for attr in ("ascii", "hAnsi", "eastAsia", "cs"):
        rfonts.set(qn(f"w:{attr}"), FONT)
    pf = style.paragraph_format
    pf.line_spacing = 1.0
    pf.space_before = Pt(0)
    pf.space_after = Pt(0)
    return content_width(section)


def add_name(doc, name):
    p = para(doc)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = p.add_run(name.upper())
    run.bold = True
    run.font.size = Pt(NAME_PT)
    return p


def add_contact_line(doc, items, availability=None):
    """items: [{text, url?}] joined by SEP, right-flush under the name.

    availability (profile.json, e.g. "Expected Start Date: July 2027") closes
    the same line in bold. It fits because the portfolio and GitHub links print
    as "Portfolio" and "GitHub" (Rahul, 8 Nov 2026): 488pt of the 523pt line at
    8.5pt, so the header keeps its height and no résumé re-fits for it.
    """
    p = para(doc)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    for i, item in enumerate(items):
        if i:
            run = p.add_run(SEP)
            run.font.size = Pt(CONTACT_PT)
        if item.get("url"):
            add_hyperlink(p, item["url"], item["text"], size_pt=CONTACT_PT, font=FONT)
        else:
            run = p.add_run(item["text"])
            run.font.size = Pt(CONTACT_PT)
    if availability:
        run = p.add_run(SEP)
        run.font.size = Pt(CONTACT_PT)
        run = p.add_run(availability)
        run.bold = True
        run.font.size = Pt(CONTACT_PT)
    return p


def add_section_header(doc, title, first=False, body_pt=BODY_PT):
    """Blank line, then caps + a thinThickSmallGap rule. `first` is unused: the
    blank paragraph after the contact line is in the source document too."""
    blank(doc, body_pt)
    p = para(doc)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(title.upper())
    run.bold = True
    run.font.size = Pt(HEADER_PT)
    bottom_border(p, "thinThickSmallGap", 18)
    return p


def _entry_line(doc, width, text, right, space_after=0):
    p = para(doc, space_after=space_after)
    p.paragraph_format.keep_with_next = True
    right_tab(p, width)
    p.add_run(text).bold = True
    if right:
        p.add_run("\t" + right).bold = True
    return p


def _mark(doc, p, kind, **info):
    """Note a paragraph the progression timeline passes; finish() draws it."""
    if not hasattr(doc, "_timeline"):
        doc._timeline = []
    doc._timeline.append({"p": p, "kind": kind, **info})


def _measure_lines(marks, body_pt, margin_in):
    """Each marked heading's and bullet's line count, as Word will break it."""
    script = Path(__file__).with_name("measure_lines.mjs")
    items = [{"kind": m["kind"], "text": m["text"], "right": m.get("right")} for m in marks]
    payload = json.dumps({"bodyPt": body_pt, "marginIn": margin_in, "items": items})
    try:
        out = subprocess.run(["node", str(script)], input=payload, capture_output=True,
                             text=True, encoding="utf-8", check=True)
    except FileNotFoundError:
        raise SystemExit("nus_style: the progression timeline counts its lines with Node "
                         "(scripts/resume/measure_lines.mjs); install Node and run npm ci")
    except subprocess.CalledProcessError as error:
        raise SystemExit(f"nus_style: measure_lines.mjs failed:\n{error.stderr}")
    counts = json.loads(out.stdout)
    if len(counts) != len(items):
        raise SystemExit(f"nus_style: asked for {len(items)} line counts, got {len(counts)}")
    return counts


def finish(doc, body_pt=BODY_PT, margin_in=None):
    """Draw the progression timeline add_entry and add_bullet marked: a node at
    each joined title and, beside every paragraph between two of them, a stretch
    of rail as tall as its lines (a title's from or to its node). The builder
    calls this once the document is complete."""
    marks = getattr(doc, "_timeline", [])
    if not marks:
        return
    counts = iter(_measure_lines([m for m in marks if m["kind"] != "blank"], body_pt, margin_in))
    advance = body_pt * LINE_EM
    node_y = body_pt * NODE_Y_EM
    shape_id = 1000
    for m in marks:
        lines = 1 if m["kind"] == "blank" else next(counts)
        node = m.get("node")
        top = node_y if node and not m["above"] else 0
        bottom = node_y if node and not m["below"] else lines * advance
        joins = not node or m["below"]
        if bottom > top:
            shape_id += 1
            anchored_shape(m["p"], shape_id, "progression rail", "rect", TIMELINE_X - RAIL_W / 2, top,
                           RAIL_W, bottom - top + (RAIL_OVERLAP if joins else 0), TIMELINE_COLOR,
                           z=RAIL_Z + shape_id)
        if node:
            shape_id += 1
            d = OPEN_NODE_D if node == "open" else NODE_D
            paint = ({"fill": "FFFFFF", "line": TIMELINE_COLOR, "line_w": OPEN_NODE_STROKE}
                     if node == "open" else {"fill": TIMELINE_COLOR})
            anchored_shape(m["p"], shape_id, f"progression node {node}", "ellipse",
                           TIMELINE_X - d / 2, node_y - d / 2, d, d, z=NODE_Z + shape_id, **paint)
    doc._timeline = []


def add_entry(doc, width, section_type, entry, role, first=False, body_pt=BODY_PT,
              connect_above=False, connect_below=False, node=None):
    """One bold line per entry, right-flush dates, with the name order set by
    the section:

        education         Organization<tab>Dates, then the degree on its own line
        national-service  Organization, Role<tab>Dates
        everything else   Role, Organization<tab>Dates

    The Nov 2026 master CV prints its co-curricular entries Role first, where
    the older source document flipped leadership; only national service still
    leads with the organisation ("Republic of Singapore Navy, Naval Chef &
    Base Support Assistant"). server/resumeStyles.mjs:nusEntryHead agrees.

    The progression timeline: `node` ("open" for an entry still running,
    "filled" for one that ended) marks an entry that another of its company
    sits beside; `connect_above` runs the rail up through the blank line to the
    entry before, `connect_below` down towards the next.
    """
    if not first:
        spacer = blank(doc, body_pt)
        if connect_above:
            _mark(doc, spacer, "blank")
    org = entry["organization"]
    date = entry["dateLabel"]
    if section_type == "education" or not role:
        head = org
    else:
        head = f"{org}, {role}" if section_type == "national-service" else f"{role}, {org}"
    p = _entry_line(doc, width, head, date)
    if node:
        _mark(doc, p, "heading", text=head, right=date or None, node=node,
              above=connect_above, below=connect_below)
    if section_type == "education" and role:
        p = _entry_line(doc, width, role, None)
        if connect_below:
            _mark(doc, p, "heading", text=role, right=None)
    return p


def add_bullet(doc, text, body_pt=BODY_PT, connect=False):
    """`connect`: the next entry belongs to the same company, so the
    progression timeline's rail runs beside this bullet (see TIMELINE_*)."""
    p = para(doc)
    pf = p.paragraph_format
    pf.left_indent = Inches(BULLET_LEFT_IN)
    pf.first_line_indent = -Pt(BULLET_EM * body_pt)
    p.add_run(BULLET + text)
    if connect:
        _mark(doc, p, "bullet", text=text)
    return p


def add_skill_line(doc, label, items):
    p = para(doc)
    p.add_run(f"{label}: {items}")
    return p


def add_text(doc, text, body_pt=BODY_PT):
    """A plain body paragraph: the master CV's summary, unlabelled like it."""
    p = para(doc)
    p.add_run(text)
    return p
