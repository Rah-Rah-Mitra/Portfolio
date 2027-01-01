# CLAUDE.md — Portfolio repo guide for AI agents

React 19 + TypeScript + Vite portfolio site for Rahul Mitra, with an in-repo
resume generation pipeline. `npm run dev:vite` (port 5173, see
`.claude/launch.json`), `npm run typecheck`, `npm test` (vitest),
`npm run test:e2e` (Playwright).

Before any resume change, read `.agents/skills/resume-editing/SKILL.md`.

## UI — Industry design system (the ONLY design system)

The mounted UI is the blueprint **"Field Workbench"** built on the Industry
design system (reference docs vendored in `design/industry/`; approved source
mockups in `design/mockups/`). All new UI work
follows it — steel-blue accent `#5980a6` on a light technical ground, Barlow
Condensed headings over Barlow body, square corners, hairline borders, `+`
registration marks (`.blueprint` + four `<i class="corner …">`), duotone
imagery (`.duotone`), Lucide-style icons at stroke 1.5. Single light look — no
dark scheme, no accent switcher. Tokens + all component classes live in
`index.css` (`--color-*`, `--font-*`, `.btn`, `.tag`, `.input`); never
hard-code a hex or font the tokens carry. Contrast rule: text on solid accent
fills uses the `--color-accent-700` step (not raw accent), and the smallest
annotation text uses `--color-neutral-700` — pinned by axe scans in
`tests/e2e/quality.spec.ts`.

- Desktop ≥881px: `components/workbench/FieldWorkbench.tsx` — a windowed
  drawing set (11 draggable windows over a blueprint desk, crane-rig physics
  from `lib/rig.ts`). It boots (`INITIAL_OPEN`) with Home / Dossier focused in
  front of the Estate, which sits in Selected Work's old slot (420, 96; its CSS
  restates applyBounds' clamp, so hydration moves nothing); Selected Work is a
  click away on the rail and the dossier's own button. App registry/data
  adapters: `lib/workbench.ts` (ids reuse `lib/workstation.ts` so the AI
  assistant + `server/pageAgent.mjs` command contract stay valid). Window
  sections keep their anchors (`#home
  #work #experience #all-work #systems-lab #technical-lab #world #domains #proof
  #resumes #contact #resume-builder`, `experience-<id>`, `project-<id>`) — the
  assistant cites them (`allowedLinks` in `lib/askPageState.ts`, pinned against
  the registry by `tests/page-agent-server.test.ts`) and
  `tests/semantic-render.test.ts` pins `experience-<id>`/`project-<id>`. The
  DOM ids are hardcoded in the window bodies (`WorkbenchWindows.tsx`,
  `ResumeBuilder.tsx` and `estate/EstateWindow.tsx`, whose `id="world"` the
  Estate keeps), not derived from the registry, so renaming one passes
  the tests and strands the assistant.
  `#flow-shop` and `#drop-test` are in-window targets, not citable anchors; the
  FX panel opens the latter with `dispatchWorkbenchOpen({ appId: 'systems-lab',
  targetId: 'drop-test' })`.
- Mobile ≤880px: `components/workbench/FieldIndex.tsx` — one searchable
  registry with traverse/crane rigs. SSR renders both surfaces (CSS hides
  one); after hydration `App.tsx` prunes to the active one. Keep `App`
  render-pass free of `window` access — the build prerenders it. The Estate has
  no 3D there: `estate:sample-town-n5` is a text row (PROJECTS, modelled on
  `resume:builder`, its detail the window's pinned description) whose OPEN ON
  DESKTOP is `/?app=world-3d`, and `APP_TO_ROW['world-3d']` expands it when that
  link comes back to a phone, and when the assistant opens `world-3d` there (a
  window with a row of its own opens that row, whatever the command's
  `targetId`; the resume builder's likewise).
- **Mechanism bench** (`components/workbench/MechanismBench.tsx`, inside the
  Systems Lab window — no new app id, no new anchor). Six live mechanisms drawn
  from a planar projective geometric algebra: `lib/pga.ts` (core), `lib/pgaDraw.ts`
  (blueprint kit), `lib/pgaMechanisms.ts` (the six). Ported from the 83-asset
  library in `design/mockups/pga*.js`; `tests/pga-port.test.ts` replays each one
  against its original and compares every canvas call, so the port cannot drift.
  Three host rules the file exists to keep: canvas work happens only in an effect
  (`kit()` reads `devicePixelRatio`, and `App.tsx` is prerendered), canvases are
  found by DOM scan rather than refs (when the workbench re-rendered every window
  on open/close, that detached refs and blanked all six; window bodies are
  memoized now (`MEMO_BODIES` in FieldWorkbench), but the scan stays the rule),
  and the kit's caption
  colour is `--color-neutral-700`, not the mockup's `--color-neutral-500` — axe
  cannot see into a canvas, so that would have broken the contrast rule while
  passing CI. Mechanisms are authored in a fixed 320×230 frame and only ever
  scale **down**; upscaling goes soft because the backing store caps at 2×.
- **Systems Lab exhibits** (desktop-only, each a `<Hoist>` after the mechanism
  bench — no new app id). FIG. 05d `FlowShopBench.tsx` (`#flow-shop`): a seeded
  F3|prmu|Cmax teaching model in `lib/permutationFlowShop.ts` (pure, no imports:
  Taillard generator, Johnson/CDS, NEH, the exhaustive 720-order optimum, Taillard's
  lower bound, `explain()`). Synthetic jobs, unrelated to FIG. 05a (the Abbott
  work) — never let it borrow Abbott's words. No JS animation; its CSS transitions
  switch off under the motion rule below. FIG. 05e `DropTest.tsx` (`#drop-test`):
  the old Smash/Gravity word physics, contained — six stacks of the competency
  tools in a 640×280 cm rig. `lib/dropTest.ts` owns layout, units and both force
  models; `DropRig` (matter-js at a fixed 1/60 s) is `lib/dropRig.ts`, imported
  beside matter-js (`lib/physicsRuntime.ts`) when the rig is first needed —
  neither is in the main bundle, so never import `dropRig` statically. One rAF, stopped when every
  block sleeps, the rig is offscreen, or motion is halted; halted, a strike
  resolves straight to rest. Interactive stages stop `pointerdown` natively, or
  FieldWorkbench's hoist nudge swings the card under the visitor's drag.
- **Camera Lab** (`CameraLab.tsx` is the whole Camera window body, inside
  `#technical-lab`): one synthetic 35 mm camera and 9×6 checkerboard read through
  four modes — `intrinsics | extrinsics | optics | stereo`, ids the assistant
  targets via the `portfolio:camera-lab-mode` event — plus a seeded Zhang
  calibration. The math is pure (`lib/cameraModel.ts`, `lib/cameraCalibration.ts`,
  `lib/cameraFigure.ts`). The Zhang solver (`lib/cameraCalibration.ts`) is
  imported dynamically on the first Calibrate, out of the main bundle; the seeded
  views the prerender draws are `lib/cameraCalibrationViews.ts` (re-exported by
  the solver), so only import the solver statically from tests. Its known answers in `tests/camera-model.test.ts`
  and `tests/camera-calibration.test.ts` are pinned: a number that moves means
  the math moved, so justify it against an independent check (e.g. OpenCV
  `calibrateCamera`) before re-pinning — never just update the expectation. No
  animation loop; the prerender is the full Intrinsics view.
- **Estate (WIN-07)** — app id `world-3d`, anchor `#world`, FIG. 07, retitled
  "Estate" (label and short label); still 11 windows, no new id or anchor, and a
  building id never goes into `targetId`. It shows Sample Town N5, the generated
  HDB estate of the Bonsai-Estate submodule (a sample, "not a real town" — that
  phrase is pinned in four places). Three layers, each heavier one lazy:
  1. **View** (main bundle, prerendered): `estate/EstateWindow.tsx` (`EstateView`
     + a bootstrap) and `estate/EstateRegistry.tsx` — duotone poster
     (`<picture>`, lazy, from the catalogue), FIG. 07 caption, and a side panel
     that is its own scroller (the sheet does not scroll: DESIGN.md's
     one-scroller exception) with the facts, 14 building rows as buttons,
     `#estate-keys` in a closed `<details>`, the spatial RECORD links, the repo
     link and the CC BY credit linking `/estate/LICENSE.txt`. Every value is read
     from `lib/estate/catalogue.generated.ts` (written by the pack tool; never
     hand-edit it — it carries only what the main bundle reads: one line per
     site with its storey range written out, and the two byte totals the Load
     label counts; per-site file sizes stay in pack.json). No canvas is
     prerendered; no id starts with `experience-`, `project-` or `selected-`; no
     `Hoist` wraps the stage. The `<figure>` is FIG. 07 (corners, caption); the
     stage (`[data-estate-stage]`) is a layer inside it holding the poster,
     plate, HUD and canvas, and gets `role="application"`/`tabIndex=0` only while
     live or frozen — never on the figure (axe `aria-allowed-role`). Its
     `aria-describedby` is the HUD's short per-mode summary `#estate-keys-desc`
     (`hidden`, always in the tree): `#estate-keys` sits in a closed `<details>`,
     which Chrome keeps out of the accessibility tree. The window boots open
     behind Home, so its lazy poster is part of every desktop visit's first
     view; on a phone the hidden surface keeps it unloaded, except without
     JavaScript, where browsers ignore `loading="lazy"` (~50–70 KB) —
     accepted: §9.2 pins the prerendered `src`.
  2. **Controller** (`estate/EstateController.tsx`, a lazy chunk the bootstrap
     imports the first time the window is open — at boot on a desktop, never on
     a phone, where App drops the desktop surface right after hydration (the
     bootstrap reads App's `(max-width: 880px)` query) — or when a focus request
     or row press comes first): renders nothing, reports an `EstateModel`
     (`estate/estateModel.ts`, types only) to the view. It exists because the
     main bundle may grow by at most 12,000 B for the Estate; policy, presence,
     Esc and the engine lifecycle do not fit in that and decide nothing before
     the window opens. It runs `lib/estate/policy.ts resolveEstatePhase` on what
     `estate/usePanePresence.ts` observes (a MutationObserver on the section's
     `style`/`data-focused`, an IntersectionObserver on the stage,
     visibilitychange, `onMotionChange`; **never** the `WORKBENCH_WINDOW` event,
     which belongs to the sound cues) plus `useOptionalExperienceMode()` — whose
     new `resolved` flag, not `capabilities !== null`, says the policy has
     resolved, so a deep link never flashes consent. Phases: poster, consent
     (Save-Data, reduced motion, `?mode=scan`; the Load label is generated from
     the catalogue and never understates the download; Save-Data loads lean),
     loading (automatic loads wait for `readyState` complete, then idle, and
     for the window to have been in front once — the policy's `raised`, which
     the controller latches: the boot layout opens it behind Home, so a visit
     that never brings it forward fetches only the poster and the controller;
     the rail, a deep link, the assistant and any press inside it focus it),
     live, frozen (closed, hidden, off screen), released (closed 30 s, or the
     rail's DESK — a close counts as DESK only when `.wb-rail-desk` was pressed
     within a second and every window is closed; closing the last window by hand
     waits the 30 s like any close; and a window seen again with a context lost
     while frozen and never restored, which cannot draw: released and loaded
     afresh from the HTTP cache with the camera pose kept — Fly and Walk resume,
     a Plan comes back as Overview from its camera — never shown live on the
     dead canvas — e2e case 9b), lost / unavailable (two live resets a
     minute, no restore in 5 s) / error / stale (Reload). A failed engine or
     controller **chunk** is Reload too, never Retry: a browser keeps a failed
     `import()` in its module map for the document's life, so importing again
     makes no request; Retry stays for failures after the chunk ran (pack files,
     engine errors), which fetch afresh. Esc is scope 2: one native keydown listener on the section
     peels one layer per press through `lib/estate/input.ts decideEscape` and
     stops propagation only for a press it consumes, so FieldWorkbench's handler
     minimises on exactly the rest. A press or focus in the body raises an
     unfocused window (`dispatchWorkbenchOpen`), except from the titlebar. Focus
     moves (to the stage after a clicked Load, a registry fly-to) are requests
     the view carries out after its commit, never on an automatic load or a
     focus request, and a clicked load's move is cancelled by any press or focus
     outside the window meanwhile (it must not pull a window the visitor left
     back over the one they chose). A live window that fails moves focus from
     inside it to the side panel's Retry/Reload (scrolled into sight) and back to
     the stage on restore; the HUD hands focus to the stage (or, from inside a
     popover, to the control that opened it: KEYS, or the lift chip) whenever
     the focused control vanishes or is disabled, so focus never falls to the
     body and the next Esc never skips the window's layers. Plan's room list in
     the side panel (outside the HUD's root) has the same rescue of its own, and
     its "Walk into …" puts the keys on the stage, pointer or keyboard. The registry mirrors
     the HUD's Enter and Exit under one row (`EstateModel.rowAction`: Enter on
     the selected row, Exit on the row of the building Walk stands in), and a
     registry Enter, like a registry fly-to, puts the keys on the stage.
     The side panel's polite status line speaks phase changes (a row pressed
     before live says "Load the 3D estate to fly there" there); the HUD's hidden
     status speaks the camera's location. `portfolio:estate-focus` (`lib/estate/events.ts`) requests are
     held until live and delivered once, and never move DOM focus; in consent
     they highlight the row and say "Load the 3D estate to fly there". A request
     with `enter` walks in (at its storey, by lift, when it names one), one with
     a storey alone opens Plan there (the plan already on screen counts as done:
     a model repeats its command on a follow-up, and `planView` refuses the
     storey it shows), anything else flies to the building.
     **`focusEstate`** (P6) is the assistant's way to send them:
     `{type:'focusEstate', site, storey?, enter?}`, checked in three places
     that cannot share code and must agree — `AskThePage.tsx validatePageCommand`
     (main bundle: reads the catalogue's storey range `'L1–L16 + RF'` rather than
     carry `lib/estate/ids.ts`), `server/pageAgent.mjs sanitizeCommands`
     (`canonicalEstateSiteIds`, `ESTATE_SITE_STOREYS` and `normaliseStoreyTag`
     restated beside the canonical id lists) and `lib/estate/events.ts` (the
     viewer's): an unknown building drops the command, a storey that building
     lacks drops only the storey (`L05`/`l5` → `L5`, `rf` → `RF`), `enter` only
     as a boolean. `applyCommand` opens `world-3d` with `targetId: 'world'` and,
     80 ms later, dispatches the event: a building id never goes into
     `targetId`. Both local fallbacks route a named building word for word the
     same: "blk 501"–"blk 512" (also "block 509", "blk-509", "blk. 509", "blk
     0509") → that block, car park / carpark / mscp → MSCP_513, hawker /
     neighbourhood (or neighborhood) centre / nc 514 → NC_514, with `enter: true`
     for into / enter / walk / inside, and otherwise `openDesktopApp world-3d`
     (513 is the car park's number, never a block); the reply is the same
     Estate description either way. The model is told the command in the
     prompt's list and in SITE_EXHIBITS' Estate line. Pinned by
     `tests/{assistant,page-agent-server,estate-assistant}.test.ts` (the 14 ×
     {L5, L05, RF, L99} table, the three checks against the catalogue, phone
     starters never sending it).
  3. **Engine + HUD** (`estate/engine/**`, `estate/live/**`: three r186,
     camera-controls; built as `assets/estate-engine-<hash>.js` plus
     `EstateHud-<hash>.js`), reached only through `estate/loadEngine.ts` (one
     shared `import()` of both, not cached on failure; a 404 means the site was
     redeployed under the page → `stale`, Reload) and known to the shell only
     through `estate/engineApi.ts` (types only). The controller finds the stage
     by DOM scan (`[data-estate-stage]`), mints a fresh token per instance and
     drops events carrying any other. The engine appends its own canvas to the
     stage, takes pointer and wheel input on that canvas only and keys only when
     the stage itself is the target (scope 1, so HUD and registry buttons keep
     native Enter/Space), and writes `data-estate-draws/-tris/-ms/-programs/-fades/-band`
     on the stage at most twice a second (`-fades`: level cross-fades started,
     P6, which e2e cases 2 and 11 require to be above 0 and case 23 counts
     over a fly-to, running and paused).
     - `engine/core.ts` draws, with `renderer`, `clip`, `loaders`, `materials`,
       `scene`, `streaming`, `loop`, `governor`, `levels`, `stats` and
       lifecycle` beside it: one token palette (`lib/estate/palette.json`, a 64×1
       texture read at start through `shellDom.readTokenColours`; six programs, every switch a
       uniform — toon shading too: one `uToon` IUniform shared by every material
       of the kit snaps a Lambert surface's lit ratio to three bands
       (`uToonCuts`/`uToonLevels` from `lib/estate/toon.ts toonBands` over the
       scene's own sky and ground colours, the top band the token itself; glass
       untouched, no discard) and turns the line work to ink (the façade ink and
       the massing's storey lines read the cut slot, accent-900; Plan's room
       marker, a lit surface in the edge slot, keeps accent-700), with the
       program key unchanged — no colour in
       engine code. Toon is also the **illustration style** (render-quality
       P3–P4, `lib/estate/illustration.ts`; `core.ts applyStyle` sets `uToon`,
       `uStyle` and the ink's wobble together and writes
       `data-estate-style="illustrated"` on the stage, a `READOUT_ATTRIBUTES`
       key, so a release clears it): under `uStyle` the bands are redrawn as a
       hand-drawn aerial (`toon.ts illustratedColour`, which the shader mirrors:
       a lit face its token washed toward the palette's `paper` slot, shaded ones
       times `uStyleLevels` tinted toward `shade`; façade glass washed too,
       interior glass untouched); foliage reads a four-step green ramp shifted
       by the tree's tone, grass a pale green wash; three buildings
       (`accentRoofs`: NC_514, then farthest-point BLK_512 and BLK_504; never
       the car park) draw their up-facing "Roof waterproofing" faces
       (`ROOF_UP_MIN` against a face normal from screen derivatives, so parapet
       sides keep neutral-400) in an accent token through one `uRoofSlot` per
       building that its massing, F, D and interior uniforms share; tree crowns
       carry an ellipsoid-fit smooth normal (octahedral bytes in `_meta.y/.w`,
       `scene.ts prepareCrownNormals`; the pack writes 0 there, harness-checked)
       that lights them under the style, and the near set (`_STOREY.w = 1`) gets
       an ink rim from N·V against its own `fwidth`, widened to
       `CROWN_RIM_FACET` within `CROWN_RIM_MAX_PX`, in CSS pixels
       (`uPixelScale`, written by `setInk`, so DPR 2 and a governor notch keep
       its weight), faded out below `CROWN_RIM_MIN_PX`. **Known gap:** the
       rim is broken on the pack's low-poly crowns (an interpolated normal meets
       N·V = 0 only at outline vertices; P7's crowns or a subdivision would fix
       it), the far 12-triangle crowns get none, and where a lobe meets its
       crown nothing is inked. The style's derivatives sit under uniform
       `if`s, so the default look pays nothing for them. `index.css` multiplies
       a paper wash (warm `--color-estate-paper`, two pools, static grain) over
       the canvas while live or frozen: no frame of its own, but a compositor
       blend every frame the canvas draws, unmeasured on a hardware GPU. Toon
       without the style (the old flat bands, `uToonLevels`, "the top band the
       token itself") is reachable from the kit only, kept as its fallback.
       The palette's slots 0–31 are the pack's (`PACK_SLOTS`; materials stay
       under it), 32–40 engine-only extras — `--color-estate-foliage-{300…600}`,
       `--color-estate-roof-{a,b,c}`, then `paper` (neutral-100) and `shade`
       (accent-300) — and the `--color-estate-*` tokens are read by the engine
       and the `.wb-estate*` rules only, never site UI
       (`tests/estate-palette.test.ts`). **Tree variation** (P5, not gated by
       the style: the default look has it too): `lib/estate/treeVariant.ts`
       hashes each tree's quantised position and species into a scale
       0.85–1.15 about its foot, an aspect, a heading, a tone (0–3,
       `_STOREY.y` = tone + 1) and 0–2 lobes (crown copies reaching 1.0–1.15 of
       its half-width, trunk collapsed by `_STOREY.z`); the full tree and its far
       crown take the same varied matrix, and both draws carry the lobes, so a
       tree keeps its outline across the swap — instances only (capacity
       count × 3, a re-partition uploads `mesh.count`'s range), each booked at
       its mesh's whole triangle count, which the renderer counts; the
       partition still reads the pack's translations, and
       `tests/estate-tree-clearance.test.ts` proves no varied crown reaches a
       building footprint (on v1.3 the nearest leaves stay 3.5 m off a wall);
       the façade's edges are **ink quads** (`engine/ink.ts`, the
       sixth program in place of the old `LineBasicMaterial`): `facadeParts`
       turns each F file's LINES primitive into a plain Mesh over an
       InstancedBufferGeometry (one quad a segment, 16 B: the 16-bit ends, the
       storey for `uStoreyMask`/`uBand`, the slot), a constant
       `INK_WIDTH_CSS_PX` × pixel ratio wide, coverage antialiased in the
       fragment shader with butt ends (`inkFade.ts inkAlongCoverage`: square
       caps blended every joint twice and beaded a fading line), clipped at the
       camera's near plane (`uInkNear`), and faded by distance to nothing at the
       ink's reach (`inkReachFade`; `uInkWobble`, a static sin-free 2-D offset
       per stored end, so segments sharing a vertex stay joined, is 0 unless
       the illustration style is on, `STYLE_INK_WOBBLE_PX`, and clamped to
       `INK_WOBBLE_MAX_PX`); blended, no depth write,
       `forceSinglePass`, `DRAW_ORDER.ink` (0.5) in the transparent list after
       Plan's depth-writing interior (0; drawn after the ink it painted over
       half of each overhanging line) and before the interior glass (1), each
       end pulled toward the eye by the depth its half width plus
       `INK_DEPTH_MARGIN_PX` spans on screen (a pixel footprint, not a share of
       the distance, which showed ink through parapets far out), F and massing
       keeping polygonOffset while it draws. The ink's reach is moved, never
       set (`stepInkReach`: a whole reach in `INK_RETREAT_MS`, to 0 over a tier
       notch or the switch, back out, a third when toon or the lens moves the
       edge reach; a cut when halted, frames through `activity.tweens`), so its
       edge travels rather than popping; F's cost counts the ink's draw and two
       triangles a segment on buildings within that reach (as
       `tests/estate-budget.test.ts` models it). **Aerial ink** (2026-11-28):
       while the Edge lines are on, every building keeps thin outlines out to
       the fog's end, on every tier — the tier's rule and toon decide only the
       line work (`core.ts`: `edges` drives the detail reach, `settings.edges`
       alone the outlines, so low and min without toon draw outlines and no
       line work). At decode (`facadeParts(root, site.footprint)`,
       `streaming.ts`) `lib/estate/outline.ts outlineMask` picks F's OUTLINE
       segments: a wall's top (the highest level line where something on that
       wall, lines within 0.6 m in plan and one direction, lies below and
       nothing above — anywhere, so the hawker hall's eaves over its open
       sides count), its base (the reverse, but only on the footprint ring
       within 1 m), one of a parapet's two edges (of tops within 0.35 m, the
       higher, then the one nearer the ring, where it covers 80 % of the
       other), and at each footprint vertex the longest vertical run within
       0.6 m. Since the slab blocks' LINES hold vertical edges only at the void
       deck and the parapet, the runs also take F's own triangle corners
       (`ink.ts cornerPieces` → `outline.ts verticalFeatureEdges`: vertical
       edges at a footprint vertex where two faces meet at more than 30°, a
       two-sided panel's front and back never counting, joined per storey so
       the façade mask still hides them by band), appended to the outline
       where the LINES draw less than 80 % of them: 3,309 pieces, 2,539 on
       509–511; nothing drawn F does not hold. `inkData` puts the outline
       first in the instance buffer (`FacadeParts.outline`: 7,484 over the 14,
       of 72,547 LINES segments plus the pieces; pinned per building in
       `tests/estate-engine-parts.test.ts` as a regression snapshot, the rules
       themselves in `tests/estate-outline.test.ts`) and stores each outline
       record's slot plus `INK_OUTLINE_SLOT` (the palette's size), which the
       vertex shader takes off again: the flag travels with the segment, never
       a per-material count. Beyond the detail reach `applyLevels` sets
       `geometry.instanceCount` to the outline count — same mesh, draw and
       program — (and draws no line work at a detail reach of 0, even on a box
       holding the eye); outlines fade by `uInkOutlineReach`, the fog's end and
       never short of the line work's reach × `OUTLINE_FULL_RATIO`, over that
       ratio, and by `uInkOutlineFade`, the switch eased over `INK_RETREAT_MS`
       (`core.ts outlineOn`: the reach stays put, so turning them off never
       sweeps a front in from the horizon), and the line work as before, so
       the switch happens where it already shows nothing. Classifying costs
       2–15 ms an F file at decode (Node). Massing gets the same:
       `massingParts` adds each mesh's feature edges (`ink.ts inkFromEdges`,
       three's `EdgesGeometry` at 30°, measured in the stored frame, whose
       scale is uniform in every v1.3 massing; 2,182 segments over the 14) as
       an ink Mesh child (`MassingNode.ink`, `materials.massingInk` over the
       massing's own uniforms, so it fades with the box), drawn with the
       massing within the outline reach and uploaded with it in the same
       ticket. Detail selection books it all (`levels.ts levelCosts(site,
       INK_NONE | INK_OUTLINE | INK_ALL, out, counts)`,
       `LevelWiring.setInkCounts(index, outline, massing, segments)` as F and
       the massing attach; until F's counts are known F books the pack's
       edges): the massing's draw plus two triangles an edge at every level
       within the outline reach, F's outline beyond the detail reach, every
       segment (the pieces included) within it. During a cross-fade the
       massing's ink (alpha 1 − x) and F's outline (x) cross over where their
       corners coincide, dipping to about 75 % at mid-fade: accepted. The min
       tier's draws are the tight cap: the widest-lens proof's worst pose draws
       59 of 60 (49 before), the floor itself, pinned in the test; three's flat-shading normal is guarded
       against a zero screen derivative, `materials.ts FLAT_NORMAL_GUARDED`:
       SwiftShader gave one at eye-level poses on a heading that is a multiple
       of 90°, `normalize(0)` is NaN and the face drew black, 17 % of the frame
       at Blk 509's stair 5 and 21 % in the car park's lobby; e2e 8a and 8b
       screenshot the canvas there and fail on pure-black pixels); massing → F → D
       per building by screen-space error within the tier's caps
       (`lib/estate/{lod,tiers}.ts`: 150 draws and 1.2 M triangles at the top
       tier; the focus building — selected, flown to, entered, or just walked
       out of — is never drawn as massing once its F is resident: its step to F
       is taken first, still within the caps, or an exit arc that lands past
       F's switch distance at min showed the block just left as a grey box;
       the min tier draws trees within 15 m whole, crowns beyond); a drawn
       massing ↔ F switch, and F → D, is a 250 ms cross-fade, not a cut
       (render-quality P6: `lib/estate/lod.ts LodFades`, fed by the selector's
       `from` and `since`; D only fades in, D → F is a cut, D → massing fades F
       out with D gone at once): both levels draw, split by a complementary
       interleaved-gradient-noise dither (`materials.ts FADE_DITHER`, per
       building `uFade` = share, +1 in / −1 out; the massing, F/ink and D each
       hold their own — D's uniforms share F's mask, band, cut and roof but not
       its `uFade` — and F's ink scales its alpha by F's share), read only under
       `#ifdef DOUBLE_SIDED`: a fading material is made two-sided through the
       one owner of a material's sides, `materials.ts setSides` (reasons
       `SIDES_PLAN`, `SIDES_FADE`; `setPlanSides`/`setFadeSides` each set only
       their own, so Plan and a fade never undo each other), glass's exact
       configuration bar `depthWrite`, so glass's programs (**still six**;
       `setSides` undoes only sides it set, so a material built two-sided
       stays so), alpha 1 while fading (the front-face programs' OPAQUE
       define does that steady; F's window backs are the 35 % glass-interior
       slot), and while the cut is off its back faces are discarded (an open F
       shell showed its lit inside). Fading faces are in three's transparent
       list at `DRAW_ORDER.surface`, which `renderer.ts transparentOrder`
       draws nearest first (they write depth), the ink, glass and marker far
       first after them. A fade starts only where its outgoing level fits in
       the room the selection left, and books that cost (`bookedTris`/
       `bookedDraws`) in the next frame's reserve for as long as it runs; an
       outgoing level whose cost grows past its booking (its ink coming into
       reach) ends the fade (the caps hold with the overlap:
       `tests/estate-budget.test.ts`, every visible building fading both ways
       on a 40 m grid), at most `LOD_FADE_MAX` (6) run at once (let in by
       building index, not importance), frames come through
       `activity.tweens`, only the frames where a fade starts or ends (a
       material changes program, `scene.sidesChanged`) and the one after are
       `excluded` from governor and G3 samples — a running fade's frames are
       judged, its cost is real load — `scene.markSeen` keeps a fading-out F
       seen (F is pinned, so this only keeps its clock honest; a fade whose
       outgoing level stops being resident, as after a context reset, ends),
       and under `motionHalted()` (Reduce camera motion included) every swap is
       a cut; downloads through
       `lib/estate/scheduler.ts` (≤ 4 at once, ≤ 1 upload ticket a frame — one
       part with its children: the massing's ink, a few kilobytes, goes up
       with its mesh —
       pre-gzipped files sniffed and inflated by `DecompressionStream`; a file
       whose bytes had all arrived when its want flapped off is decoded and
       kept, never fetched again — only an abort while the body is still being
       read loses it; downloads plus a compile in hand are the stage's
       `data-estate-pending`, written as they change). It
       renders only on change (`lib/estate/frameLoop.ts`) — **at rest it requests
       no animation frames**; a level step held by lod's 400 ms dwell is woken by
       one timeout (`LodSelector.holdUntil`), not by rAF — and its governor
       (`lib/estate/governorCore.ts`) steps pixel ratio and tier down on dropped
       frames and probes back up. A window over half dropped closes after 1 s and
       20 frames instead of 2 s and 60 (once a calibration less than 10 s old says
       the scene, not the display, is slow); a pixel-ratio notch's buffer
       reallocation waits for the first frame without motion (2 s at most), then
       for the GPU to drain (`engine/drain.ts`: a fence after the last frame, no
       frames meanwhile, its status read between tasks): resizing a canvas makes
       the browser wait on the main thread for every frame still queued, which on
       SwiftShader was the notch's whole 72–402 ms long task, against 3–5 ms for
       the same resize of a drained GPU. Never "fix" it with a `getParameter`:
       every such read is the same wait. Without KHR_parallel_shader_compile
       (SwiftShader) warm-up links each program in its idle slot (`getUniforms()`),
       or three links it at its first draw, a 150 ms task mid-walk. The
       calibration burst never runs under the visitor's hand. A boxless host
       (a closed window is `display:none`) keeps its last size, and `resume()`
       reads the size synchronously, so a reopen never draws at 1 × 1. The
       site's quadrants and trees have one material each (one may never serve a
       Mesh and an InstancedMesh: three re-resolves the program twice a frame);
       P5's interiors keep that rule. The
       starting tier is read from the renderer string in `engine/renderer.ts`
       (never in `lib/experienceMode.ts`, whose test bans GPU probes) or from
       `?estate-quality=high|mid|low|min`. On a lost context the engine reports
       `lost`/`restored` and the shell counts live resets; `dispose()` is the
       ordered teardown and emits nothing. F triangles and D instances carry
       their storey (`_meta`, `_STOREY`.x) so P5's façade mask can hide a band:
       the storey of the interior chunk that holds the same surface, not the
       band of its height — a stair's top riser and handrail belong to the
       storey below, NC 514's hall roof to L1 — and the pack tool refuses any
       tag under which the mask would hide a surface nothing draws or draw one
       twice (`maskCoverage`; docs/portfolio/estate-pack.md "Façade storeys").
       Never re-tag F by height. Every F panel is two-sided in the pack, so F's
       one front-faces-only material still draws glass from indoors.
     - `engine/interior.ts` (P5, owned by the core as `core.interiors`): the
       building the camera is inside (footprint + 0.5 m) or peeking at (within
       6 m), its storey S (eye − 1.6 m with 0.25 m hysteresis, or Walk's floor
       through `setStoreyHint`), and the band [S − k, S + k] from
       `lib/estate/storeys.ts` — k ≥ 1 on every tier, 1 when peeking. The band
       opens only once the interior file is fully on the GPU (and, peeking, the
       façade is resident): T as two InstancedMeshes (opaque, glass; ≤ 5
       instances at T(0, FFL, 0) · the node TRS, storey written to `_STOREY`),
       R and furniture gated by the interior's own `uBand`, specials per storey,
       and the building's F/D/edges hiding exactly the band through their shared
       `uStoreyMask` (F's slab of S + k + 1 stays as the ceiling). A band change
       writes instances and uniforms only — 0 bytes. Until resident, F and D stay
       whole and `EstateView.interior.state` reads `streaming`; an interior, walk
       or nav file that fails its 2 retries makes it `failed` with a reason
       (Enter, Plan and walk-in off for that building). The building the camera
       is inside is held at F (lod `maxLevel`), and the interior's triangles and
       draws are booked as the reserve before any building. Furniture: full kits
       within the tier's radius, stand-ins beyond (the kit's height profile in
       10–30 triangles: a tile top over a steel pedestal, not a crate), band
       storeys only.
       Walk grids (`lib/estate/walk.ts`), nav
       files (`lib/estate/nav.ts`: rooms with `{S}`/`{SS}` templates expanded,
       lifts, doors, stairs, spawns) and the SN5G ground (`lib/estate/ground.ts`)
       live there too, with the Walk controls' queries: `floorQuery` (building
       grid inside its walk bounds less 0.5 m, else the ground), `locate`
       (building, storey, flat, room), `entry` (ready / streaming / failed; a
       failure's reason names what failed: interior, walkway map, or rooms,
       stairs and lifts). Every walk grid the engine fetched stays decoded, so
       `decodeWalk` keeps each stored raster run-length coded, never the unzipped
       file (30.4 MB for the fourteen, 2.0 MB as runs, `cpuBytes()`), and only
       the current building's and the walker's grids keep expanded storeys
       (`releaseIdle` on either changing). Polygon tests run over flat
       `Float64Array` rings (`storeys.ts flatRing`, cached by identity): fed three
       nested-array shapes they went megamorphic and allocated every frame.
       Accepted: above the band a stair well is an empty shaft (stairs live in
       the interior file only), ≤ 0.3 % of a floor, pinned. Pinned by
       `tests/estate-{interior,nav,ground}.test.ts` (with the engine's own T
       placement compared with F triangle by triangle, and the band's ceiling)
       and the S4–S5 rows of `tests/estate-budget.test.ts`.
     - `engine/controls/`: Overview (camera-controls with its own wheel handler
       off; the stage's non-passive wheel dollies at the cursor, so the sheet
       never scrolls; A/D and Shift+arrows pan), Fly (WASD, E/Space up, Q/C
       down, R/F look, Home back to the aerial view, drag looks; pointer lock
       only on L or CAPTURE), the 1.2 s fly-to (a cut when `motionHalted()` or
       `instant`; the bounding sphere's silhouette fills 0.8 of the short side,
       aimed at the box's middle, so a point block keeps its roof in frame; the
       chip names the building while the camera rests where the flight landed,
       even an L-block whose box centre is in its courtyard) and footprint
       picking (12 px tap slop for touch and pen, 5 px for a mouse). The first
       live frame and Home are the poster camera with its Blender lens shift
       turned into the view direction (`engine/views.ts aerialPose`; a pack
       without views uses upstream's aerial_NE numbers). `engine/navigation.ts` and
       `engine/rig.ts` are the seam every mode plugs into: `features` names the live
       commands, and every other one returns false rather than throwing.
     - Plan (P6, `engine/controls/{index,plan}.ts`, pure rules in
       `lib/estate/plan.ts`): `planView(site, storey)` flies 1.2 s (a cut when
       halted) to `tween.ts planFrame` — 55° above the horizon (polar 35°) over
       the storey's floor, the outline's half-diagonal filling 0.85 of the short
       side — and Overview's orbit controls stay on; a storey change on the same
       building only slides the target's height. `core.setPlan` →
       `interior.ts setPlan`: the building is the current one wherever the
       camera is, held at F, its interior drawn up to S only (`uBand` top = S),
       its façade masked from the band's foot to the roof, and its interior cut
       at FFL_S + the cut (1.2 m; `[`/`]` step 0.3 m within 0.3–2.4 m) through
       `uPlanCut` — all once the interior **and** the façade are resident. The
       cut's discard and its fill (back faces of opaque slots, flat
       `--color-accent-900`, the palette's `cut` slot) live only under
       `#ifdef DOUBLE_SIDED`, and in Plan `materials.ts setPlanSides` (a reason
       for the sides' one owner, `setSides`, which the LOD cross-fade shares) makes the
       building's two interior opaque materials glass's exact configuration bar
       `depthWrite` (two-sided, single pass, transparent-sorted, alpha 1), so they
       draw with glass's programs: **still six programs**, and every other draw
       keeps its early depth test. Glass parts carry `renderOrder` 1 so they
       sort after them. `view.plan` (`EstatePlanView`: site, storey, cut, the
       storey's rooms from its nav file, `ready`, the picked room) feeds the HUD
       and the side panel. Rooms are picked by a click on the floor (the ray
       meets the floor plane, `nav.ts roomAt`), ↑/↓ (W/S) on the stage (said with
       its place, "Unit 05-101, Bedroom, 2 of 105", as a `quiet` announce: no
       notice chip) or the list (`pickRoom`). The pick is marked where Plan's
       section is, just under the cut, not on its floor, which the cut walls
       hide from 55° (`PlanMarker`: a lid over the room in `--color-accent-700`
       at 22 % and a solid band of it inside the outline, ~3 px wide at the
       distance it is seen from; both with interior glass's program, so still
       six; geometry made per pick and per cut step). A pick from the list or
       the stage's ↑/↓ is also framed — the view slides 0.6 s (a cut when
       halted) to the room's middle and closes in until it fills 0.2 of the
       short side (a room under 5 m either way framed as one of 5 m), never
       further out than it was, tilt and heading kept — because a room of a
       60 m slab is a few pixels at Plan's opening view; a click on the floor
       never moves the view. PLAN while walking on a building's grid plans the
       storey underfoot; from Overview, the selection's first typical storey.
       Enter, a double-click, the HUD's or the list's Walk in, or 2 /
       WALK walk in (`walkIn`): `plan.ts walkInPoint` takes the walkable cell
       nearest the room's centre on that storey (a stair room's middle is the
       flight from below, so it looks for the room's own landing), facing the
       room's outside wall where one of 16 headings' run of floor ends at it
       (`walkInYaw`, `meetsFacade` against the footprint: the windows; 8,636 of
       15,233 rooms), else down its longest run of floor (#05-105's living room
       had opened on a blank wall with its windows behind); then the
       Enter arc with no rise comes straight down through the cut, which stays
       on until the walker lands. Every room of all 14 buildings lands inside
       itself on its own storey but one closed substation (BLK 505 L1-AM2),
       which is refused with the reason (`tests/estate-plan.test.ts`, real
       data). Esc leaves Plan **and** clears the selection (one layer, per the
       amendment), so the next Esc minimises; Home, Fly, a fly-to or Enter leave
       it too. A building whose entry failed refuses Plan with the reason.
     - Walk (P5, `engine/controls/{walk,walkMode,arc}.ts` and `engine/lifts.ts`):
       eye 1.6 m, 60°, 1.6 m/s (4.0 with Shift), ≤ 10 m/s² up and 12/s coasting
       down, ←/→ 90°/s, drag looks, the wheel and step buttons take 0.5 m / 15°.
       The floor is `core.interiors.floorQuery`: a building's walk grid inside
       its walk bounds less 0.5 m (`moveWithCollision` in ≤ 0.1 m substeps; the
       grid already has the walker's radius and the opened leaves blocked), else
       the ground; a grid not yet here leaves the ground walkable but its
       footprint blocks (`view.walk.preparing`, "PREPARING WALKWAY…"), and a grid
       arriving under a walker takes it over (snapped within 1.5 m). The feet ride
       a spring (snaps when `motionHalted()`). Ways in: `enter()` arcs 1.2 s to
       the nearest entrance spawn (rise max(20 m, half the height), 45° → 60°,
       its files at P0 from the start; refused with the reason once its entry
       failed), 2 cuts to the entrance nearest the orbit target, 2 from Fly drops
       to a floor within 3 m below, `walkFrom('BS1')` starts at the bus stop; out:
       Esc or 1 is the 1.0 s reverse arc. Stairs climb for real, or PgUp/PgDn and
       the stair chip follow the nav file's walking line at 2.0 m/s
       (`lib/estate/climb.ts`; held keys chain storeys; a movement key, drag,
       wheel, step or stick stops it there; Esc lands it at the nearer end). The
       chip needs the line within 1.5 m (3-D) **and** within 2.5 m on foot over
       the walk grid (`walk.ts walkReaches`), and never offers the storey
       underfoot: the 3-D reach alone offered stairs in flats and plant rooms
       beside a core and glided the walker through the wall. An axis slide in
       `moveWithCollision` counts only where that axis carries real motion, or a
       heading's float noise (cos(π/2) = 6e-17) skipped the doorway nudge.
       Lifts: within 1.5 m of a landing `view.walk.lift` offers the served
       levels; a ride is a 250 ms fade to paper and back (the engine's own
       `[data-estate-fade]` layer between canvas and HUD), landing 1.2 m out of
       the car snapped within 1.5 m, announced through `via: 'Lift n'`, 0 bytes.
       The strip (`view.walk.levels`, `setStorey`) routes by Dijkstra over rides
       and flights, so RF in a block is lift to L16 then the stair line, and a
       level nothing reaches is disabled with "No lift or stair reaches RF". The
       interior's band follows the walk layer underfoot, one storey up once the
       eye stands 1 m over the next floor (`walkBandStorey`: the top treads of the
       3.6 m void-deck flights). Pinned by `tests/estate-{walk-mode,walk-sweep,
       spawns}.test.ts` (the sweep's leaf footprints are
       `tests/fixtures/estate/walk_leaves.json`, from the release's web.json) and
       the real-stair case in `tests/estate-storeys.test.ts`.
     - `live/EstateHud.tsx`: survey-annotation chips over the canvas — location
       (no live role; one visually hidden `role="status"` node speaks through
       `lib/estate/announce.ts`: building, storey and mode at once, a room only
       after 1.5 s standing still; the chip itself shows the room as it changes),
       selection with mirrored Fly to and Enter ('Enter Blk 509 · 0.2 MB':
       `lib/estate/policy.ts enterLabel` over `engine.siteFiles(site)`, the
       per-site sizes only pack.json carries, with `announce.ts siteShortName`),
       OVERVIEW | WALK | FLY, Home (Walk: Start, back to the walk's spawn), Start
       at BS1, a KEYS popover (an Esc layer, next in tab order after KEYS),
       CAPTURE (which gives the stage the keys first), FULLSCREEN on `#world`,
       north arrow, KEYS ACTIVE, step buttons (every drag has one: Overview pans,
       zooms, orbits and tilts; Fly moves, strafes, climbs and looks), the
       streaming line and lean mode's "Load full detail". Walk (P5) adds Exit,
       the storey strip on the right (`view.walk.levels` top down, 'RF +45.60 …
       L1 ±0.00'; each button calls `setStorey`, the storey underfoot is
       `aria-current`, disabled and scrolled into view, an unreachable one
       `aria-disabled` but focusable, with its reason in its name and spoken when
       pressed; the strip's top is measured under the top-right row, which wraps
       at 881 px), the stair chip with ▲ / ▼ (`takeStairs`), the lift chip and
       its level panel (`view.popover === 'lift'`, an Esc layer the engine closes
       itself when the offer goes; `takeLift`, the storey underfoot disabled;
       opened by Enter on the stage, focus moves onto the nearest level and
       "Lift n: choose a level" is said, and closing hands focus back to the
       stage), walking outdoors the selection's Enter (registry row too),
       the ride caption over the engine's paper fade, "Preparing walkway…",
       "Streaming interior…" / the failed interior's reason (`view.interior`),
       a notice chip for 5 s after any spoken refusal ("No lift or stair reaches
       RF"), Walk's steps (▲ ▼ 0.5 m, ◀ ▶ 15°, strafe, look) and the 96 px touch
       stick (`.wb-estate-stick`, `setStick`; shown on the stage's first touch
       or under `(any-pointer: coarse)`, `aria-hidden` because the steps do all
       it does). Plan (P6) adds PLAN to the mode group, the storey strip in
       Overview (the selection's storeys from ids.ts' table, each opening Plan
       there: "L5 +12.00, plan view") and in Plan (the one shown current), the
       room chip with Walk in, the cut chip with ▼ ▲ (`setCut`), Overview's
       steps, and `EstatePlanRooms` — the side panel's room list, grouped by
       `lib/estate/plan.ts roomGroups` (each flat under its number; outside the
       flats a kind with six or more rooms under its plural — "Hawker stalls",
       "Shop units", "Car lots", "Motorcycle lots" — and the rest "Common
       areas"), each a toggle (`pickRoom`). The list is ONE Tab stop (a roving
       tabindex on a vertical `role="toolbar"`): ↑/↓ (←/→) move to the next room
       and pick it, wrapping, Home/End go to the ends, and focus moves after the
       commit that marks the row pressed. "Walk into …" sits under the list in a
       slot that is always drawn ("Pick a room to walk in", disabled), so a first
       pick moves no row; walking in from it puts the keys on the stage, and a
       focused control of the list that vanishes or is disabled (Esc on a room
       ends Plan) hands focus to the stage, never the page. The controller hands
       the view the list as `EstateModel.side` (the runtime's
       `EstatePlanRooms`, the HUD's props) and the registry draws it above
       BUILDINGS; a new plan scrolls the side panel to it. Its scroller chains
       to the side panel's at either end (DESIGN.md's one-scroller exception). The strips carry
       `data-estate-strip="walk|plan"`. The root carries `data-mode`, `data-transition` and
       `data-flight` for the stylesheet and the e2e. Nothing in the top-right
       row may change width between a press and its release — the KEYS chip
       reserves its longer label's width — or the row reflows under the pointer
       and the click is lost. The north arrow is an HTML dial the engine turns
       per frame (a composited transform; the inherited `--estate-north` is
       written only at rest, for a dial mounted later — written per frame it
       restyled the stage subtree, 3.4 ms a frame). `?estate-debug=1` adds the
       stats row. Its CSS is the `.wb-estate-hud*` block in `index.css`.
     - **Viewer settings** (`live/EstateSettings.tsx`, the HUD's SETTINGS
       disclosure after KEYS and before Capture, `view.popover === 'settings'`:
       Esc layer 1 with no change to `decideEscape`; `openerOf` hands focus back
       to the toggle; the panel is stateless and props-only, `data-estate-scroll`).
       `lib/estate/settings.ts` (pure, in the controller chunk) holds the model:
       walk speed 0.8–3.2 m/s (Shift 2.5×), fly speed ×0.5–2 (under the wheel's
       multiplier), look sensitivity ×0.25–3 on log-spaced stops, invert vertical
       look (first person only), the first-person lens 50–90° vertical (Walk and
       Fly; Overview keeps the poster lens), the detail level (Auto or a fixed
       tier), edge lines, toon shading, Reduce camera motion and the Performance
       readout; the defaults are today's constants, pinned to their sources, so
       a visitor who never opens it sees what the engine drew before.
       `engine.setSettings(patch)` (honoured before ready and frozen, like
       `setLean`) sanitises through `patchSettings`, which keeps the object's
       identity on a no-op (`sameView` compares it), mirrors it in
       `view.settings`, and hands it to the core (`applySettings`: lens for
       detail selection via `lod.ts modeVfov` — the nominal lens, never
       `camera.fov`, so today's 45°→60° tweens keep their K — toon, edges, the
       stats flag, the detail level) and the controls (speed scales on the
       walker and Fly, LookState scale/invertY, camera-controls' rotate speeds,
       `retargetFov` onto an Enter arc's end, a first-person lens tween or the
       camera at rest), then one `invalidate()`. Reduce camera motion is no
       separate path: `engine/index.ts` wraps the core's `motionHalted` to OR it
       in, so every flight, arc, fade, climb and orbit smoothing that honours a
       halt honours it. A fixed detail level holds its tier at that tier's full
       pixel ratio through `applyQuality` (the notch's own wait-for-stillness
       and GPU drain), never through `options.tier` or `applyNotch`, never
       touching MSAA or `estate:msaa`; the governor is not sampled meanwhile (a
       second "meter" governor keeps the readout live) and Auto resumes its
       ladder where it stood. Toon draws the façade ink on every tier (detail
       selection counts it, `LevelFrame.edges`/`inkReach`, so the caps hold) out to
       a 6 px storey (`TOON_EDGE_MIN_STOREY_PX`; at 4 px the windows' line work
       merged into a dark mass), and Edge lines off also drops the massing's
       storey lines. Walk's near plane follows the lens (`frames.ts
       nearCornerFactor`: 0.20 m / k, never under 3 cm; unchanged at 60° up to
       3.8 : 1), and elsewhere near is min(0.5, 0.9 / k) of the gap, so a stage
       wider than about 2.4 : 1 at 60° closes it in a little. Stored in this browser by the controller (`shellDom.ts`
       `estate:settings`, `{"v":1,…}` with only what differs from the defaults,
       nothing written for a visitor who changes nothing, try/catch, a reopened
       instance keeps the visit's settings when storage refuses); the bench
       neither reads nor writes them and the engine ignores `options.settings`
       under `bench`; `?estate-quality=` starts the detail on Auto and leaves the
       stored detail as it was. A closed window's HUD keeps no focus to hand on
       (`useFocusRescue` skips a section FieldWorkbench has hidden).
     - **Hidden-surface removal.** Present: the depth buffer (reversed where
       `EXT_clip_control` exists); back-face culling on every opaque material
       (the pack orients solids, panels are doubled in data); the engine's own
       per-building and per-quadrant bounding-sphere frustum culling
       (`scene.ts cull()`; three's `frustumCulled` is off everywhere); detail
       selection by screen-space error under the tier caps; the storey band's
       vertex collapse; near/far trees and furniture; and no `discard` outside the
       two-sided programs (a cross-fading building's materials join them for
       its 250 ms, P6, in the transparent list, also nearest first:
       `renderer.ts transparentOrder`). The opaque list draws **nearest first**
       (`renderer.ts nearestFirst`, installed by `configureRenderer`: three's
       default sorts by material before depth, and per-building materials made it
       building order, the room underfoot last), the 4 km ground grid after the
       surfaces (`materials.ts DRAW_ORDER`; the façade ink is blended, drawn
       after them all in the transparent list), and an
       instanced set whose instances are rewritten drops the bounding sphere three
       keeps as its sort depth. Same image (an exact 11-pose pixel diff against
       the previous order), same draws and triangles; the saving is fill, which
       SwiftShader's timings do not show. Not adopted, with reasons: hardware
       occlusion queries (results at least a frame late: frames at rest or
       popping, CI flake, and a block is seen through its void deck so a building
       proxy is rarely hidden); occlusion horizons and 2.5D occluders (void decks
       and the open-sided car park and hawker centre do not reach the ground);
       software occluder rasterisation (the eye-level void-deck strip stays open,
       so it culls little for its bytes); portals and potentially visible sets
       (need window openings in the pack); Hi-Z and a depth pre-pass (programs,
       readback or twice the draws for a cheap fragment shader); fog-end and
       per-instance tree culling (negligible, or an upload per rotation).
     Test seams: `?estate-quality=` and `?estate-release-ms=` (100 ms–30 s; only
     ever shortens the 30 s release hold). `?estate-quality=` and the bench do
     not take the viewer's stored detail level (above); `?estate-release-ms=`
     leaves the settings alone.
     **`?estate-bench=1`** (P7, plan §12.4; `=max` runs it in the maximised
     window, the bench pressing Maximize itself) turns on the debug readouts and,
     once live, runs the benchmark route by itself: `engine/bench.ts`, a chunk
     of its own (`estate-bench-<hash>.js`) that `engine/index.ts` imports only
     when the shell passed `bench`, so no visitor downloads it (never import it
     statically, in any spelling: `tests/estate-boundary.test.ts` resolves every
     reference in the app with the TypeScript parser, and the build's
     `check-bundle` fails a main bundle or Load click that carries its schema
     string `portfolio/estate-bench/1`). One run per page: an engine released
     mid-route stops it at its next step (every wait checks `core.isDisposed`;
     the report says "engine disposed"), and a later instance does not start
     another. It drives the public
     engine handle — S1 → an orbit sweep → BS1 → Enter Blk 509 → stair 5 to L2 →
     the strip's lift to L5 → Plan L5 → walk into #05-105 → L12 → Esc → fly to
     NC 514 → the hall → the car park's ramps L1 → L3, plus a 16 s
     `bs1-recovery` leg — starting each walked leg from a named spawn
     (`walkFrom`) so window size cannot change the route, and logs one JSON
     report to `window.__estateBench` and the console: per segment dropped %
     (the governor's own rule), interval p50/p99, CPU and GPU p95, draws,
     triangles, GPU MB with the buffer, /estate/ bytes and requests, long tasks
     (Chrome), long animation frames with their script, frame gaps over 50 ms
     (Firefox's stand-in), programs and governor changes; and a verdict
     (`lib/estate/bench.ts`: ≤ 2 changes a segment, 0 requests on stairs and
     lifts). Each segment carries G3's figures beside the raw ones: `g3` leaves
     out the frames that uploaded, compiled or followed a resize, and those at a
     level cross-fade's program switch (the core's
     own `excluded`, passed through `core.probe`), `settled` also the first 5 s
     after live and after each notch change (G3's 4× CPU row); the verdict's
     `gaps` and its `g3` worst-segment figures read those, over §12.4's route
     (`s1-first-frame` and `bs1-recovery` left out). The render core feeds it
     through `core.probe` (null otherwise). SwiftShader numbers are
     software-rendering numbers: the route, the byte and governor checks hold
     there; the timings are for real GPUs.
  The GPU claim (`lib/gpuClaim.ts`, event `portfolio:gpu-claim`): while live,
  focused and under no `.panel-backdrop`, the controller holds
  `claimGpu('estate')`, and a mounted desk backdrop yields — it keeps its context
  and last frame, stops animating, and reads "HELD · ESTATE"
  (`desktopBackgroundPolicy` reason `yielded`, checked last, just before
  `running`). Each instance that goes live sends one `estate_live` analytics
  event (`lib/analytics.ts`: tier, MSAA, ms from start() to live, lean,
  resumed) from the controller chunk; the main bundle pays 8 B for it.
  The pack (`public/estate/v1.3/`, raw-content-hashed immutable names; P4b loads
  `poster`, `s0`, `f` and `d`, P5 adds `i`, `w`, `nav` and `ground`) comes only from the pack tool (see the
  Bonsai-Estate section). **The pack is committed**: `pack.81601b6c.json` and
  its 76 files (2,408,673 B; with `public/estate/LICENSE.txt`, the 78 files
  `git ls-files public/estate` lists, all `-text`), packed with `--release`
  from Bonsai-Estate **v1.3's published release** (2026-11-28: a crown
  silhouette per tree species, 172–348 triangles a full tree where v1.2 drew
  one 108-triangle icosphere for all five; nothing else changed) — the two
  assets downloaded from the GitHub release (sha256 `47ba7db9…` model,
  `dc2a4274…` reports, equal to the candidate's `release_manifest.json`, and
  checked against a candidate pack with `--expect-assets`), tag `v1.3` =
  `c9ff55a` = the gitlink (`source.commit`; `buildCommit` `0b9cc4b`) — with
  `--verify` identical and `estate:check --provenance --zips` green. Upstream's
  exporter wrote Yellow flame's shared mesh as five identical copies; the pack
  tool packs copies of one species whose content is byte-identical as one
  mesh, with a warning (`scripts/estate/lib/site.mjs meshContent`), and still
  refuses copies that differ (fixed upstream in `d093595`, Bonsai-Estate#4:
  a crown vertex on half a 0.1 mm step rounded apart per tree; the next release
  writes one mesh a species and packs without the warning); the committed
  `catalogue.generated.ts` (`dev: false`) is that run's. The site builds and
  tests from these files alone: a clone without the submodule passes
  `npm run build` and `npm test`. S1–S5 are pinned to this pack's name in
  `tests/estate-budget.test.ts`; replacing it is the runbook's "Moving to a new
  version" (one `public/estate/v*` folder, pack + catalogue + gitlink + re-pins
  in one commit). It is gated three ways: `tests/estate-pack.test.ts` fails
  when any `/estate/` URL the catalogue names is missing under `public/` and on
  a dev catalogue under CI/Vercel; `npm run estate:check` fails on both everywhere; and
  `scripts/check-bundle.mjs` (the build) fails when a catalogue URL is missing
  from `dist/`, and on a dev catalogue on Vercel or CI. A committed pack must
  also carry every class this engine reads (`SHIPPED_CLASSES` in
  `scripts/estate/check.mjs`: poster, s0, f, d, i, w, nav, ground, and each site's
  interior, walk and nav file), checked by estate:check and
  `tests/estate-pack.test.ts`: the P5 real-data suites skip without them, so
  the gate is what fails. The engine pins are a tripwire at measured + 5 %,
  re-pinned 2026-11-28 at the user's approval for the aerial outline ink and
  the render-quality work before it (ink quads, LOD fades, toon, tree
  variation): 296,000 B gzip for the Load click, which measures 281,862 B;
  950,000 B for the engine chunk, the plan's ceiling itself (it measures
  946,999 B, 3,001 B under it, and its + 5 % passes the cap), so
  `engineMinified` has no re-pin left and must never be re-pinned again: the
  next engine growth past 950,000 B must be trimmed or moved into a lazy
  chunk; the plan's 950,000 / 307,200 B are the hard ceiling. The chunk the engine shares with its HUD is named
  `estate-shared-<hash>.js` in `vite.config.ts` (Rollup otherwise names it after
  whichever pure module it lists first), and the engine chunk is found by the
  module it holds, not by its facade, which Rollup drops once the bench chunk
  imports from it. Main bundle: 506,606 / 508,834 B since the root's
  `onCaughtError` (+226 B over 506,380 B, see Gotchas); 506,423 B when the desk drawing set landed
  (which moved the desk-backdrop layer and its policy out of it, −2,807 B, and
  spent 896 B on its gate, toggle, plate slot and copy); 508,334 B before, since
  the Estate became a boot window (+160 B; the P6/P7 review left it at 508,174 and the release
  round unchanged; the viewer settings added nothing: `lib/estate/settings.ts`
  lands in the controller chunk, 30.9 kB, which no pin counts).
  Pinned by `tests/estate-window.dom.test.tsx` (fake engine; the real HUD inside
  `<FieldWorkbench/>` for the Esc layers, Walk's lift panel and strip, Enter on
  a focused HUD button, and the touch stick), the Estate cases in
  `tests/workbench-deeplink.dom.test.tsx` and `tests/workbench-links.test.ts`
  (exact links, no hex anywhere under `estate/`, identical double render),
  `tests/estate-boundary.test.ts` (the import rules above),
  `tests/estate-runtime.test.ts` (the loader), `tests/estate-engine-*.test.ts`
  (teardown with a fake canvas, the pure helpers, parts decoded from the pack
  when one is present), `tests/estate-budget.test.ts` (C11's caps over the
  70,560-pose grid on the pack's numbers, and §7.11's S1–S3 pinned per pack:
  a re-pack must re-pin them with a reason), `tests/estate-reader.test.ts`
  (every GLB against pack.json: required extensions, ≤ 65,535 vertices a
  primitive, `_META`/`_STOREY` u8 × 4), `tests/estate-pack.test.ts` (the merge
  gate above), `tests/estate-controls*.test.ts`, the Estate shell case
  in `tests/e2e/quality.spec.ts`, and `tests/e2e/estate.spec.ts`, which runs the
  real engine in its own Playwright project, `chromium-webgl` (SwiftShader
  flags): live within 30 s inside the caps, fly-to, Esc layers, axe, consent,
  no-WebGL, **zero animation frames at rest**, a fly-to that cuts while motion
  is paused, the Save-Data byte count against its label, stale, HUD mouse
  clicks with the stage focused, a fully clean axe scan, a reopen drawn at full
  size and detail, Reload after a failed engine chunk, and P5's tour (8a: Enter
  Blk 509 from the registry, step buttons to stair 5, ▲ L2, the strip's lift to
  L5 with 0 requests, the lift panel, a clean axe scan in Walk, then the Esc
  layers out to a minimised window; 8b: the car park's ramp from L1 to L2 by
  holding W; 8c: the hawker hall) and slow-then-failed interiors (13: F stays
  whole, "Streaming interior…", then the reason, and Enter refused), and P6's
  Plan (18: Blk 509 L5 from the Overview strip, ↓ cycling rooms aloud, the cut,
  six programs, a clean axe scan, Enter walking into the bedroom with nothing of
  Blk 509 fetched again, then PLAN from Walk planning L5; 19: Esc out of Plan
  clears the selection, the next Esc minimises; 21: the room list by keyboard —
  the same focusEstate twice keeps the plan, one Tab stop, arrows pick, the
  first pick moves no row, "Walk into …" puts the keys on the stage so Esc goes
  to Overview, Esc on a room lands on the stage and the next Esc minimises),
  the assistant's local fallback walking into the hawker centre
  (20) and the phone's Estate row at 390 × 844 (10), and P7's GPU reset (9:
  WEBGL_lose_context lose → `lost` → restore → `live` on the same canvas with
  the same triangles, never `unavailable`; then the FX smoke switched on runs
  under the FX panel and reads `yielded` / "HELD · ESTATE" once the panel
  closes) and release-and-reopen (14: `?estate-release-ms=1000`, closed 2 s,
  the canvas gone, live again within 10 s, never `unavailable`), and 9b (a
  context lost while closed, never restored: reopened, live on a new canvas),
  and the viewer settings (22: SETTINGS by a mouse click with the stage holding
  the keys and nothing in the row moving, axe finding nothing with it open,
  toon shading still six programs and changing the drawing, zero animation
  frames at rest after a change and at a fixed level, the lens to 90° in Fly by
  the slider's End key without moving the camera, the readout's tier following
  Low and back to Auto, Esc from a switch closing it with focus on the toggle,
  Restore defaults; 22b: settings kept across a reload), and the LOD
  cross-fade (23: a fly-to to Blk 509 after a warm-up round trip raises
  `data-estate-fades`, the GL programs alive never above six at any point of
  it (counted at the context's own createProgram/deleteProgram, unthrottled,
  and equal to the readout at rest), no pure-black pixels after, zero
  animation frames at rest; with motion paused the same round trip leaves
  the count where it was). `tests/estate-budget.test.ts`
  also proves the widest lens (90°, every height, edge lines on every tier) and
  S4, S4-min and S5 at it inside the caps.
  No case waits for the network to go idle once the window is open — the rest
  of the page decides that (the closed résumé builder POSTs `/api/resume` and
  previews a PDF, which headless Chromium takes as a download; the spec stubs
  it) — "booted" is the page hydrated (`.fi-root` gone) and "settled" is the
  engine's own report: `data-estate-pending` (downloads plus a compile, written
  as it changes) at 0 and no `data-flight` for 750 ms. Only the cases that count
  what was fetched (1, 6, 10) still wait for idle. Checked 6-way parallel ×2.
  The tour moves by step buttons because they are discrete; its routes assume the
  entrance Enter's arc picks from a landed fly-to at 1280 × 720. Restated constants in
  the view (`ESTATE_DISPLAY_NAME`, `ESTATE_REPO_URL`, `ESTATE_FOCUS_EVENT_NAME`,
  the shell's tier list) exist so the main bundle need not import `lib/estate`
  modules that build tables at import; the DOM test pins each to its source
  (AskThePage's catalogue-based storey check and the server's storey table are
  pinned by `tests/estate-assistant.test.ts`).
  **Known gaps, not yet fixed:** a Plan is not restored after a release (it
  comes back as Overview from its camera, cut and pick gone); the assistant's
  local fallback reply does not mention Plan; coplanar flicker under Plan's
  cut is untested; a download aborted after its headers but before its body
  was read is requested again on the next want (a disk-cache hit in
  production, and the bench sees it as a second request); the LOD cross-fade
  (P6, e2e case 23) is checked by its counter, programs, black pixels and
  rest, not by its look (no screenshot compares a fade's frames), a fade's
  first frame draws the incoming level at share 0, a
  fade still running when its building's level moves again ends there and
  then (the next swap starts a fresh one or cuts), its dither is
  screen-locked (it shimmers a little under camera motion), and with more
  than six swaps in one frame the nearest building may cut while far ones
  fade. **Hardware GPU** (2026-11-29, the deployed site, AMD Radeon 890M,
  ANGLE D3D11, Chromium, 1280 × 720 × 1): starts at mid ×1 with MSAA and
  never moves (0 governor changes; it does not probe up to high on 0 %
  dropped), the bench's verdict good in 96 s (every segment p50 16.7 ms,
  0 % dropped bar `esc-overview`'s 1.6 %, one 23 ms PostHog recorder task;
  GPU p95 0.5–4.1 ms; peaks 764,379 triangles, 65 draws, 25 MB), fades
  running on a fly-to with 6 programs, 0 frames at rest, toon, Walk (stair 5
  included) and Plan with no black pixels. Not yet verified: Firefox and
  pointer lock (plan §12's sign-off).
- **FX desk backdrops** (`DeskBackdrop.tsx`, first child of `.wb-desk`, desktop
  only — in the main bundle it is only a gate that opens in an effect; the layer
  is the lazy `DeskBackdropLayer.tsx`, one `EngineBoundary` per engine so one
  engine's failure is a `console.warn` that leaves the others up): three FX-panel
  toggles. Two are off at boot — the N-body field (`NBodyField.tsx`,
  a 2-D fast multipole solver in `lib/nbody/fmm.ts` run by `workers/nbody.worker.ts`,
  painted by `lib/nbody/paint.ts`) and WebGL2 stable-fluids smoke (`FluidField.tsx`).
  Each engine is a lazy chunk loaded on first switch-on. `lib/desktopBackgroundPolicy.ts`
  decides for those two: mount only once `allowHeavyAssets` (false under reduced motion and
  Save-Data), then freeze rather than tear down when the page hides or motion
  halts. The panel's hold wording is `lib/backdropHold.ts` (main bundle; the
  policy, which is not, re-exports it). The third, the Estate drawing set, is on
  at boot and has its own policy (next bullet). Settings are `BackdropSettings` (`lib/backdropSettings.ts`) in
  `EffectsProvider` (`contexts/PhysicsContext.tsx`); DeskBackdrop reads
  `EffectsContext` directly so a bare `<FieldWorkbench/>` still mounts in tests.
  A mounted backdrop also freezes (reason `yielded`, "HELD · ESTATE") while the
  Estate window holds the GPU claim (`lib/gpuClaim.ts`, see the Estate bullet).
  `.wb-backdrop-caption` renders only while N-body or smoke is mounted (estate
  e2e case 9 counts one caption), and the drawing's canvas is
  `canvas[data-drawing-canvas]`, never `data-backdrop` (quality.spec counts
  exactly two of those).
- **Desk drawing set** (the FX toggle "Estate drawings", on at boot; spec
  `docs/portfolio/desk-drawing-set.md`): line drawings of Sample Town N5 — the
  site plan, L1, typical and roof plans, an exploded axonometric, the stacked
  block and the aerial through the poster camera (`views.aerialNE` as a shifted
  pinhole, `lib/drawings/project.ts`, so the welcome registers with the poster it
  replaces) — drawn on the desk behind the windows on the desk's own 24 px grid,
  one square a whole number of metres. **Data** is committed and generated:
  `lib/drawings/site.generated.ts`, `sheetLoaders.generated.ts` and
  `sheets/<ID>.generated.ts` ×14, written by `npm run drawings`
  (`scripts/drawings/build.ts` through `export.mjs`, Vite SSR) from the committed
  pack alone (pack.json, nav, ground; never `external/`). Never hand-edit them;
  after a release re-pack run `npm run drawings` and commit both together. Two
  staleness gates: `tests/drawing-set.test.ts` regenerates in memory and compares
  byte for byte, and `checkDrawingSet` in `scripts/check-bundle.mjs` fails a
  deploy whose drawing set names another pack, sha or generator digest, or is
  `dev` on Vercel/CI. The digest covers `GENERATOR_SOURCES` — build.ts and every
  `lib/estate` module and JSON it reaches by a relative value import (plan, nav,
  ground, ids, walk, `packBudgets.json`, `palette.json`, …) — so an edit to any of
  them, an engine re-pin included, needs `npm run drawings` in the same commit
  (it then rewrites only the `generatorDigest` line). The generator asserts what the drawing relies on
  (axis-aligned rooms inside the footprint, door depths, flights = ΔFFL,
  rectangular cores), so a pack that breaks one fails generation rather than
  drawing wrongly. **Chunks:** the layer (with `lib/drawings/{policy,occupancy,
  deskWatch}`) watches the desk — windows by their section `style`, docks, the
  hint, the plate, the Estate poster's last rectangle — and loads
  `drawing/DrawingField.tsx` only once a sheet fits (`sheetRegions`: a free
  rectangle of 11 × 8 squares), else `data-drawing-state="covered"`: every
  1280–1536 boot parks behind Home and the Estate (layer chunk only), DESK or the
  last window closed plays the film, and at 1920 × 1080 finished sheets read in
  the free bands. DrawingField paints one still cover under Save-Data or reduced
  motion at boot; otherwise it imports `drawing/drawingFilm.ts`, which requests
  animation frames only during an act (holds are `setTimeout`s, rest after 240 s
  without input) and subscribes to the GPU claim, the motion switch and
  visibility itself, cancelling its frame synchronously. Building sheets load per
  hero. `checkDrawingChunks` keeps the drawing out of the main bundle and holds
  the gzip caps (layer 4,400; layer + field 24,000; film 12,800; a building
  4,800; the last two re-pinned for the sheet traverse at 21,748 and 11,621 B
  measured + 10 %). **Honesty:** nothing is drawn the data does not hold (no door swings,
  glazing, columns, hatch or parapets); inferences are labelled (walls as the
  poché between spaces, lift cores, massing to the RF level, on every sheet that
  draws them, aerials included); a dimension whose value cannot be placed is not
  drawn (stairs, cores and ruler levels are labelled where the scale leaves room,
  and drawn regardless); every placed sheet's chip carries
  `CREDIT`, "a generated sample, not a real town or HDB’s own plans" and
  `/estate/LICENSE.txt`, whose "Desk drawing set (derived)" section lists the
  inferences. Inks are tokens mixed with `--color-bg` under contrast ceilings
  (`lib/drawings/ink.ts`: strokes 2.2:1 on the desk, 1.6:1 behind windows, fills
  1.5:1). Runtime drawing code imports `lib/estate` types only, never
  `fetch(`, `'/estate/'` or a hex (`tests/estate-boundary.test.ts`, "the desk
  drawing set"). DOM: `.wb-drawing` (the canvas host, before `.wb-backdrop`, so
  smoke composites over it) and `.wb-drawing-text` (labels and the opaque chip,
  after it), both `aria-hidden`; under the film a third, `.wb-drawing-nav` (after
  the text, NOT `aria-hidden`, `pointer-events: none`, `tabIndex` −1 for focus to
  wait on through a park): the **sheet traverse** (`drawing/SheetTraverse.tsx`,
  field chunk, DrawingField's portal), a `role="toolbar"` on the chip's top row —
  ‹ › a sheet, « » a building, a station per sheet with its reason in the name when
  closed, one roving Tab stop, a focus rescue, the trolley a CSS transition the
  motion rule stops — asking the film's `goTo` (E19 RE-ISSUE; one paint when
  halted) and fed by its `onNav`. The film adds the row (`NAV_H`, 30 px) to the
  chip's box only, in the margin over the chip band, never to the band the sheets
  are measured in: shrinking that area dropped BLK 510's 3D sheets at 1280 × 720
  (pinned in drawing-film.dom). The title plate's `.wb-plate-slot` takes the
  sheet's two caption lines and CSS hides its SHEET row only while the slot is
  filled. Pinned by `tests/drawing-*.test.ts`, `tests/desk-drawing.dom.test.tsx`,
  `tests/drawing-{film,nav}.dom.test.tsx` and `tests/e2e/drawing.spec.ts` (1920
  reading with 0 frames in a hold, DESK's welcome then site plan, 1280 parked,
  reduced motion and Save-Data stills and their downloads, `?mode=scan`, FX off,
  axe, the traverse's place, pointer, keyboard and paused jumps).
- **Motion rule.** `lib/motion.ts`: `motionHalted()` is prefers-reduced-motion OR
  the FX "Pause all motion" switch (`html[data-motion-paused="true"]`), and
  `onMotionChange()` re-syncs. Every animation loop stops, or draws one still
  frame, through it; no loop queries prefers-reduced-motion on its own
  (`lib/experienceMode.ts` reads it once, for the heavy-asset policy).
  Loops also sleep when idle instead of requesting a frame every vsync: the
  window rig in FieldWorkbench stops once springs settle and wakes through
  `wakeRef` (scroll, nudge, drag, focus/layout, resize, motion change, sheet
  content resizing); MechanismBench stops while no canvas is on screen. Both
  are pinned in tests/workbench-rig-idle.dom.test.tsx and
  tests/mechanism-bench.dom.test.tsx. The Estate engine renders only on change
  and, halted, turns every flight into a cut while a visitor's own drag still
  redraws; the real engine is pinned idle and cutting by
  `tests/e2e/estate.spec.ts` (cases 11 and 12), not by a fake. The desk drawing
  set's film requests frames only during an act (`lib/drawings/schedule.ts`:
  `startAct()` is its only frame source), sleeps through its holds on timers and
  rests after 240 s without input; halted, an act ends in one paint
  (`tests/drawing-schedule.test.ts`, `tests/e2e/drawing.spec.ts`).
- Retained layers: `AskThePage` (AI), `EffectsLabPanel` (FX) and
  `AudioSpriteController` (opt-in sound cues) plus their providers
  (`ExperienceModeProvider`, `EffectsProvider`). The panels reach the workbench via
  the `portfolio:workbench-open` CustomEvent (`dispatchWorkbenchOpen` in
  `lib/workbench.ts`). Lab and window outcomes are `PortfolioWorldEvent`s
  (`lib/worldEvents.ts`) that only the sound cues listen to (`lib/audioPolicy.ts`).
- The pre-2026-09 "continuous field test" UI — `PortfolioExperience`,
  `WorkstationShell`, the appearance system, the optical world and Courier, the
  ASCII background, the retired scene's Three.js and GSAP — was **deleted** in the
  2026-10 sweep; the parts worth adapting became the features above. Git history
  has the rest (last present at `aad91d6`). Don't resurrect it. three r186 came
  back in 2026-10 only as the Estate window's lazy engine: exact pins `three@0.186.1`,
  `camera-controls@3.1.2` and `@types/three@0.186.0`, held by
  `tests/world-retirement.test.ts`, which also bans every other WebGL scene and
  in-browser IFC library (r3f, Babylon, PlayCanvas, OGL, web-ifc, That Open,
  three-mesh-bvh). Both packages may be imported only under
  `components/workbench/estate/engine/**` and `estate/live/**`, and those two
  folders are reached only by the `import(` calls in `estate/loadEngine.ts`
  (`tests/estate-boundary.test.ts`). The shell talks to the engine through
  `estate/engineApi.ts`, which is types only.

## Resume system (NUS CDE style, edition-based)

- `public/resume/generated/*` are **build artifacts — never hand-edit them.**
  Source of truth is `scripts/resume/content/*.json` (entry/bullet pools +
  per-role configs in `content/resumes/`). Styling lives in two interchangeable
  modules exposing the same names: `scripts/resume/nus_style.py` (Arial,
  A4, the NUS CDE layout — **the default since 2026-11**, measured out of
  Rahul's own master CV) and `scripts/resume/harvard_style.py` (Times New Roman,
  Harvard OCS layout — still an option, `--style harvard`). `docx_base.py` holds
  the python-docx plumbing both share. All of it is deliberate; change nothing
  there without explicit approval. `server/resumeStyles.mjs` is the JS mirror
  and has to agree with it.
- Current edition: **2026-12** (the Amazon role ended Oct 2026; Rahul's Oct
  2026 master CV wording), rebuilt in place on 2026-11-01 for his Nov 2026 VMock
  master CV (docs/resume-detail-gaps.md §16), again on 2026-11-02 for its
  update (§17: company grouping, A*STAR's dated heading, 0.5" top and bottom
  margins), again on 2026-11-08 for the next (§18: the Abbott contract and
  People's Association rewritten, the old ADAM claims retired, and a bold
  "Expected Start Date: Jun 2027" (Jul from 2026-11-29 to 2026-12-10) closing the contact line, whose portfolio and
  GitHub links now print as "Portfolio" and "GitHub"; profile.json
  `availability`, printed by both builders, harvard on its own line), and again
  that evening for the CV of 8 Nov 18:31 and the length tiers (§19: the CV's
  shorter sentences became `full`, the old long wording retired, the one-pagers
  print `standard` at 9pt, `amazon-vision.isp` retired), and on 2026-11-29 for
  Churp's launch (§22: People's Association ends Nov 2026 and is a 9-person team,
  never 11; the 150 waitlist sign-ups gave way to 80 households competing for 44
  plots; the post-launch role `churp-founding` prints above PA on all eight:
  three of its five bullets on general, one on each one-pager (two on civic)
  from its own short and standard wordings; both roles titled "(Sparks
  Citizen Developer)", organizations "(Pro Bono)"; then an outside review's
  smaller fixes: general's summary rewritten, civic's Abbott bullets made
  concrete, Volt Pulse "(Top 8 of 50+ teams)", the start date "Jul 2027"), and
  on 2026-12-10 for his 10 Dec 2026 VMock CV and post-VMock change list
  (titles and organisations: "Global Operational AI Systems & Data Engineer,
  Abbott Laboratories (Contract, Part-Time)", "Global" dropped and restored the
  same day at his word; Churp
  "Co-Founder & Software Engineer" from Sep 2025, four CV bullets; People's
  Association "Software Engineer (Sparks Citizen Developer)", no "(Pro Bono)",
  Sep 2025 – Aug 2026, its singpass bullet at "500+ users" (the 150 sign-ups
  removed at his word) and pa.churp given a standard wording; STMicro "Warehouse AI & Optimisation Engineer, STMicroelectronics (NUS
  IE3100R Capstone)" ("Capstone" once, his call; the heading then holds its
  date to 10pt, so the Abbott internship's 9.5pt is the custom auto-fit's cap
  and the canonical one-pagers stay pinned at 9pt); British spelling throughout.
  The one-pagers print Churp (cofounded; civic adds support at `full`) and PA
  beneath it: Rahul, 2026-12-10, after a build that printed Churp alone, since
  PA holds most of the Churp build. **National Service prints on general
  only** (his order for a one-pager's room: experience, projects,
  co-curricular, then NS). Start date "Jun 2027". Résumés print "A*STAR
  ARTC" (his call, 2026-12-10: the full centre name overruns the line at every
  size and the Word build cannot wrap a heading); the site and MCP keep the full
  name).
  Rebuilt in place again on 2027-01-01 for the GPA, 4.27/5.00 (education.json).
  `generated/` keeps the current + previous edition; older sets live in
  `public/resume/archive/`. Its eight PDFs were re-exported through Word
  (`export-pdf.ps1`) on 2026-11-13, replacing the LibreOffice export of 11-08
  (that machine had no Word); PDF Producer reads "Microsoft Word for Microsoft
  365". Run the Python steps through `uv run --no-project --with python-docx
  --with pypdf` where those are not installed. `general` sits at nus's 8.5pt
  floor, the master CV's own size, so any line added to it must buy its room
  elsewhere.
- Section types (`ENTRY_SECTION_TYPES` in `server/resumeAssemble.mjs`, which every
  list of them reads; `build_resumes.py` loads the same pools): `education`,
  `experience`, `research`, `projects`, `leadership`, `national-service`, each
  `content/<type>.json`, plus `skills` and `summary` (profile.json's paragraph,
  general only, never a role résumé). A projects section may set
  `"render": "cv-inline"` (one bullet per project, "Role, Organization (Date):
  text", the master CV's format); an entry selection may set `gpa: false` and
  `date: false` (an undated heading for an entry whose bullet says when; no
  canonical résumé uses it since A*STAR's heading took its dates). The JS and
  Python sides implement each and have to agree. `after` is retired: company
  grouping (Ordering policy, below) does what it did, and zod strips it from an
  old link.
- Eight outputs: six role-targeted one-pagers, `highlights` (one-page best-of
  across all profiles), and the two-page `general` master CV, which is the
  document `rahul-mitra-master-cv.docx` is the ground truth for. Every config
  declares its own `bodyPt` (9 on the one-pagers, 8.5 on general) and `marginIn: 0.5` —
  do not assume a size. The pins are the JS auto-fit's landing in `nus`, stepped
  down while a selected bullet runs past the checker's three-line budget or an
  entry heading cannot hold its date. The fit model counts pages, not heading
  width, so `verify_resumes.py` checks the second (a date printed against its
  heading's text). Since the length tiers (2026-11-08) every one-pager prints
  `standard` at 9pt, the most the entry headings allow (above); the JS
  short-first fit picked the short wordings software-engineer and highlights
  record per bullet. general stays at 8.5, the master CV's own size, though 9
  fits two pages. `--style harvard` reuses them
  best-effort and ships nothing.
- Edition bump checklist:
  1. Edit content JSONs, then `npm run resume:lint`.
  2. `python scripts/resume/build_resumes.py --edition <YYYY-MM>`
  3. `powershell -File scripts/resume/export-pdf.ps1 -Edition <YYYY-MM>`
     (MS Word COM; prints each document's page count. `-UseLibreOffice` hands
     over to `export_pdf_libreoffice.py`, which requires the real fonts and
     corrects the rule; with no Windows run that script directly, see the
     skill's "No Windows?" note, and re-verify)
  4. `python scripts/resume/verify_resumes.py --edition <YYYY-MM>` must pass
     (page counts: `general` = 2 pages, all others = 1; contact links in DOCX
     rels and PDF annotations; content assertions; no company's entries split
     in any DOCX; no heading date printed against its text).
  5. Visual QA: render PDFs to PNG (pdftoppm) into `.impeccable/resume-qa/`
     and inspect.
  6. `git mv` the now-oldest edition from `generated/` to `archive/`.
  7. Bump `resumeEdition` in `siteConfig.ts` **and** the hardcoded general-PDF
     path in `server/pageAgent.mjs` (an .mjs file — it cannot import the TS
     constant).
  8. Update the edition-stamped URLs in `public/llms.txt`, then `npm run
     snapshot` and commit `server/portfolio-snapshot.json`.
- Ordering policy (user-mandated, revised 2026-09): experience/education/
  leadership sort by END date first - entries still running first by start date
  descending, then ended entries by end date descending; an entry is still
  running exactly when it has no `end` key. This replaced a strict start-date
  sort, which put People's Association (ended Sep 2026) below the Abbott
  internship (ended Jun 2026). Never "relevance-first". **A*STAR, Churp and People's Association come first** (Rahul,
  2026-12-28, when the Abbott contract ended Dec 2026): each carries `lead: true` in
  experience.json, which both builders sort above everything, so the order is
  A*STAR, Churp, PA, STMicro, Abbott contract, Abbott internship; the site's
  `experienceRecords` does the same with `LEAD` in portfolioData.ts, start dates
  after. A*STAR is work experience, not research, prints on
  all eight résumés, and reads
  "Jan 2027 – Present", no "(Incoming)", so it needs no edit
  when it starts (it runs to May 2027). One rule on top
  (user-mandated, 2026-11-02): **entries of the same company sit together,
  whatever their dates.** The group takes its first-sorted entry's place and
  keeps the date order inside, so the Abbott internship always prints under the
  Abbott contract it became. A company is the
  `organization` minus trailing parentheticals ("Abbott Laboratories
  (Contract)" = "Abbott Laboratories (Converted to Contract)"), or an entry's own
  `company` where its organization line does not carry it ("Churp (Pro
  Bono)", from PA's Sparks programme, names People's Association, 2026-11-29);
  projects are
  never grouped. `company`/`group_by_company` in build_resumes.py and
  `company`/`groupByCompany` in resumeAssemble.mjs are the same rule twice.
  **The progression timeline** (Rahul, 2026-11-29; design E2, picked from six
  drawn through Word, which replaced that morning's plain left-border rule): one
  company's neighbouring entries get a node beside each title in the left
  margin, a ring while the entry runs (no `end`) and a filled dot once it has
  ended, joined by a rail, all 808080, as LinkedIn draws a progression. No
  title, order or line changes. They are DrawingML shapes anchored to the
  paragraphs they pass (wp:anchor, wrapNone: nothing reads them as text), each
  paragraph with its own stretch of rail so Word carries it over a page break;
  a border could not do it (Word draws a left border at most 31pt left of the
  text, and the bullets start 33pt in; `w:bar` draws nothing). Each shape's run
  goes BEFORE its paragraph's text: Word anchors a shape on the line its run is
  on, so one after the text of a split paragraph landed on the next page.
  Geometry, the same in `nus_style.py TIMELINE_*` and `resumeStyles.mjs
  timeline`: centre x −6.5pt from the text column, node at the title's
  capitals' middle (0.579 em below its line top), filled 3.2pt, ring 3.6pt with
  a 0.7pt stroke, rail 0.5pt, every stretch 0.25pt into the next. python-docx
  cannot measure text, so `nus_style.finish` (the builder calls it last;
  harvard's is a no-op) gets each marked paragraph's line count from
  `scripts/resume/measure_lines.mjs`, the custom builder's own wrapper, so the
  canonical build now needs Node. It cannot paginate either, so a stretch is
  its whole paragraph; `tests/resume-render.test.ts` fails if a canonical
  résumé would split one over a page. The custom builder draws each placed
  piece in the PDF and, in the DOCX, stops a split paragraph's stretch at the
  page foot and hangs the rest up from the next paragraph (`pieces`, from
  flow). Assembled items carry it: `node`, `connectAbove`, `connectBelow` on
  entries, `connect` on bullets. `verify_resumes.py` checks every paragraph:
  a rail exactly at the joined titles and the paragraphs between them, and the
  right node at each joined title.
- One-page fit trim ladder (in order): drop coursework bullet → reduce
  3-bullet entries to 2 → drop least-relevant project → then typography, which
  is the style's own ladder: `nus` holds 0.5" margins and steps the body
  10.5/10/9.5/9/**8.5pt**; `harvard` steps 10.5→10pt then margins 0.7→0.6→0.5".
  Never below the style's floor. Fit truth = pypdf page count — the JS model
  agrees with Word to within a line, but only Word is authoritative.

## Machine access (MCP + llms.txt)

- `api/mcp.mjs` is the public MCP endpoint — open read/build tools plus a
  bearer-gated job-search surface (`https://rahul-mitra.com/api/mcp`, stateless
  Streamable HTTP via `mcp-handler@2`, eighteen tools) and
  `api/portfolio.mjs` returns the same data as
  one JSON document. Both read `server/portfolioMcp.mjs`, which imports ONLY
  `server/portfolio-snapshot.json`, the resume content JSONs, and packages —
  never `portfolioData.ts`: Vercel compiles `api/` per file as native ESM with
  no bundling, so relative imports there must carry `.mjs`/`.json` and JSON
  imports need `with { type: 'json' }`.
- `server/portfolio-snapshot.json` is a committed build artifact of
  `lib/portfolioSnapshot.ts`. After changing data in `portfolioData.ts`,
  `lib/workbench.ts`, or `siteConfig.ts`, run `npm run snapshot` and commit —
  `tests/portfolio-mcp.test.ts` fails when it is stale. A new resume config
  also needs an import added to `resumeConfigs` in `server/resumeContent.mjs`.
- **Two MCP addresses, one server** (`server/mcpServer.mjs`, 2026-12-28; setup in
  `docs/portfolio/mcp-sign-in.md`). `api/mcp.mjs` is open and never answers 401.
  `api/mcp-private.mjs` answers 401 to everyone but Rahul, which is what makes an
  MCP client open a browser sign-in (WorkOS AuthKit); a tool result with `isError`
  does not. `server/ownerAuth.mjs verifyOwner` accepts an AuthKit token whose issuer
  is `MCP_AUTH_ISSUER`, audience the private address exactly, and subject
  `MCP_OWNER_SUB` (**never drop the subject check: a valid token only proves that
  somebody signed in**), or `PORTFOLIO_JOB_TOKEN` for runs with no browser. It sets
  `authInfo.extra.owner`, which `requireToken` reads. `vercel.json` rewrites the
  private address's own `/.well-known/oauth-protected-resource/api/mcp-private` to
  `api/mcp-auth-metadata.mjs`; never serve the bare well-known path, which would tell
  clients of the open address to sign in. No text an agent reads may ask for a
  token: agents refuse to work with one in the chat, which is why this exists.
  Pinned by `tests/mcp-private.test.ts`. `api/letters.mjs` still takes the token only.
- **Résumé builder.** `api/resume.mjs` renders a résumé on demand from a spec in
  the URL (`?spec=<base64url deflated JSON>&format=pdf|docx|md`, POST for long
  specs) — stateless, no storage. **Short links** (2027-01-01): a build by Rahul
  himself (`isOwner` in `server/bearer.mjs`: signed in, or the job token) returns
  `https://rahul-mitra.com/r/<id>.pdf|docx` instead, about 38 characters against
  750 to 1,080. `server/shortLinks.mjs` hashes the canonical spec to 8 characters
  and stores it at `resume:link:<id>` in the tracker's Upstash database, no
  expiry; `vercel.json` rewrites `/r/:link` to `api/resume.mjs`. Never store one
  for an anonymous caller (the build tools are open and would fill that
  database), and never delete those keys: the links are in sent applications.
  Storage down or unset, a build falls back to the long link, which always works.
  A short link renders today's content, as a long one does. `server/resumeRender.mjs` (page flow, fit) and
  `server/resumeStyles.mjs` (the two styles) are a JS port of `nus_style.py`
  and `harvard_style.py` on pdfkit's Standard-14 fonts (Helvetica for nus,
  metrically Arial; Times for harvard); its layout constants were calibrated
  from the Word output (line advance exactly 1.15x size in both fonts, Word
  takes the MAX of adjacent paragraph spacing). **It lays out exactly as Word
  does** (2026-11-13, pagination re-measured 2026-11-29), and
  `npm run resume:word-parity` (Windows with Word only, not in `npm test`)
  proves it: the builder's DOCX for 19 specs opened in Word, per paragraph line
  count and start page, 1,524 lines identical. What that took, each pinned in
  `tests/resume-word-layout.test.ts`: widths measured unkerned (Word does not
  kern; pdfkit's kerned widths kept words Word wraps); a line break after a
  hyphen between letters or digits; Word's pagination, measured on synthetic
  DOCX files a twip at a time — lines of 1.15x their size summed without
  rounding (the 1.152 once read off Word's PDF, which rounds positions to
  1/600in, left a 9pt page 1.3pt short and moved a blank line Word kept), the
  page foot on the DOCX's 16838-twip A4 with a line let end 1 twip past the
  margin, and widow and orphan control on every paragraph though no
  `w:widowControl` is written (a 2- or 3-line paragraph moves whole, a longer
  one splits with 2 or more lines each side, and a keep-with-next chain needs
  that much of its last paragraph on its page); blank lines not kept with the
  next (Word leaves one at a page foot); the nus rule at its band, no harvard
  1pt gap, 1.44pt past each margin. Re-run it after touching either file and
  before re-pinning a line count. Harvard is not in its matrix (it ships
  nothing); an ad-hoc run of 17 harvard builds, the overflowing general ones
  that used to drift included, matched Word on 2026-11-29. **Entry
  headings never run into their dates**: `headingLayout` wraps a heading
  before its right-flush column when the column plus a space would not fit
  beside it (the DOCX gets the same split, with a real `<w:tab/>` and a
  `<w:br/>`), and the fit ladder skips any rung where a heading wraps, so
  auto-fit lands the one-pagers at 9pt like the canonical ones (it was
  10–10.5pt, STMicro's and both Abbott headings drawn over their dates and the
  DOCX at 2 pages in Word); only when even the floor cannot hold a heading, or
  autoFit is off, is a wrap printed, and `fit.wrappedHeadings` names it. A
  spec's own `bodyPt` starts the ladder and it only steps down. Auto-fit never
  drops selected content. **The eight canonical résumés stay
  Word-built** (python-docx, then a Word or corrected-LibreOffice PDF export) —
  this renderer serves custom builds. Shared content lives in
  `server/resumeContent.mjs`; a new résumé config needs an import added there.
  MCP tools `get_resume_guide`, `list_resume_blocks` and `build_resume` expose
  it; agents may only select ids, never supply bullet text
  (`server/resumeGuide.mjs` is the single source of those instructions). Section
  `title` and `subject` are **closed enums** in `specSchema`, not free strings —
  a heading prints full width on the page and `subject` is the PDF/DOCX document
  title, `build_resume` is open and `api/resume.mjs` is unauthenticated, so both
  were a text channel onto a document served under Rahul's name. The enums are
  exactly what the eight canonical résumés use (the Nov 2026 master CV's
  headings, plus the retired "PROJECTS AND COMPETITIONS" and "LEADERSHIP AND
  ACTIVITIES" so older links parse), so a spec from `get_resume` still round-trips. The
  same surface is the `resume-builder` window: `components/workbench/ResumeBuilder.tsx`
  (main bundle) is only a placeholder that imports `ResumeBuilderPanel.tsx`, a
  lazy chunk with the evidence record, after mount, and the panel previews the
  real PDF in an iframe. A "Start from" preset carries everything it prints —
  picks, skills lines, per-bullet tiers (tagged in the picker until one length
  is chosen for all), its slug's wordings, the SUMMARY, the project layout
  (INLINE is the master CV's `cv-inline`; its bullets are radios) and its
  entries' order, which breaks the assembler's date ties —
  so each of the eight builds what its ready-made résumé prints
  (`tests/resume-builder.dom.test.tsx`), at the auto-fit's size (the master CV
  lands at 9pt, not its own 8.5). Bullets carry optional `deep`/`short`
  variants beside `default` and the per-slug overrides; the Python builder
  ignores any key that is not a slug, so they cost the canonical eight nothing.
  Deep detail generally needs a 2-page budget. What the repo cannot support is
  listed in `docs/resume-detail-gaps.md` — do not claim any of it.
- **Alternative phrasings.** A bullet may carry `phrasings`, a sibling map of
  wordings Rahul has approved for the same fact (`{ text, note, basis? }`). A spec
  selects one per bullet with a flat `phrasings: { "waaah.main": "landmarks-first" }`
  map keyed on the same ref findings report against. They live OUTSIDE `text` on
  purpose: `build_resumes.py` reads only `text.get(slug, text["default"])`, so a
  sibling key is invisible to Word by construction, and adding one changes no
  shipped document (`tests/resume-documents.test.ts` pins that). A key named after
  a résumé slug silently would, which is why they are not stored in `text`.
  `attestPhrasing` in `resumeCheck.mjs` gates them at commit time: tokens must be
  attested in that bullet's own approved text, metrics and product-numbers must
  match exactly, it must fit at every point of the legal typography grid (not just
  the four-rung ladder), it must earn its place, and its lead verb must hold the
  same ownership rank from `content/ownership.json` (keyed on `leadLemma` OUTPUT,
  which produces stems like `automat` and `pursu`). The guard cannot catch
  recombination, modality or implicature: it is a filter in front of review, not a
  substitute for it. `basis: "deep"` measures a phrasing against the deep wording
  instead, which is how a bullet carries a tighter form of its own long variant.
- **Length tiers** (Nov 2026, `portfolio-mcp-upgrades.md` and
  `master-cv-improvements.md`; docs/resume-detail-gaps.md §19). A bullet's `text`
  holds `short` (1 line), `standard` (≤ 2 lines), `full` (the master CV's own
  sentence; was `default`) and `deep`, budgets measured at one reference layout,
  nus 10pt 0.5in (`REFERENCE_LAYOUT`, `referenceLines` in resumeRender.mjs),
  except that an entry is budgeted at the largest rung its heading holds its
  dates at (`referenceBodyPt`: STMicro 9pt, both Abbott entries 9.5pt), since
  auto-fit never prints it larger — Rahul, 2026-11-13, "ensure the sizing does
  not cause the overflow": measured as Word measures, stmicro-or's 1-line short
  is 0.9pt over at 10pt but one line at the 9pt every build prints it at. Every
  caller passes the entry (tierFallbacks, the MCP check, block menu and
  phrasings, lint_pool, the tier test). A
  missing tier falls back towards full (short → standard → full, deep → full) and
  a slug override answers at the full step; `resumeAssemble.mjs resolveBullet`,
  `build_resumes.py bullet_text` and the documents test's mirror are the same rule
  three times and must agree. `detail` (default `standard`), an entry's `variant`
  and a per-bullet `{id, tier}` choose; `{id, top: N}` takes an entry's N
  best-ranked bullets (`rank`, 1 = strongest); `requires` names the bullets one
  reads best beside. `tierFallbacks` on every build lists fallbacks that leave a
  bullet over the asked budget (a full sentence already within 2 lines IS the
  standard, so nothing is duplicated); today exactly `swarmline.main`,
  `swarmline.coordination`, `swarmline.combined` (the one-pagers' one-line
  projects, since 2026-11-29) and `ntuc.main`, pinned in
  `tests/resume-tier-content.test.ts`, which also guards every stored tier text
  (budget, and no claim its entry's full/deep texts do not make,
  `unattestedTokens`). `fitStrategy: "short-first"` (default for one page) swaps
  the weakest bullets to their short wording, the fewest needed at each size,
  before stepping the type, never touching a bullet whose tier the spec named;
  `fit.swaps` and the built `spec` come back so DOCX, Markdown, check and links
  match. Canonical configs: `general` at `full`, the seven one-pagers at
  `standard`, 9pt, with the fit's short swaps written per bullet (Python runs no
  fit). **Entry headings cap the one-pagers at 9pt**: STMicro's heading runs into
  its date at 9.5pt and both Abbott headings at 10pt (confirmed in Word on
  2026-11-13); the builder's fit now measures that, and verify_resumes.py fails
  a date glued to its text (`GLUED_DATE`) or split across lines
  (`SPLIT_DATE`). The spec's 10pt target needs shorter titles or a style
  change, which only Rahul can approve; on 2026-11-13 he kept 9pt.
- **Résumé checker.** `server/resumeCheck.mjs` is a deterministic, rule-based
  linter. It **imports nothing** — a test enforces that, because
  `resumeRender.mjs` pulls in pdfkit (12 MB) and `ResumeBuilder.tsx` loads résumé
  modules in the browser. Text in, findings out; callers supply line counts from
  `measureBulletLines` in the renderer. Two lanes: `checkResume` runs inside
  `build_resume` and the `check_resume` tool and reports only what an agent
  selecting block ids can act on; `checkPool` runs via `npm run resume:lint` and
  reports what only a prose edit can fix (lead-verb concentration by section,
  sentence-frame concentration, tense vs an entry's own dates, deep-variant
  coverage). No score and no verdict, only counts; the gate is structural
  (`errors === 0`). Thresholds are calibrated on the real corpus and the numbers
  each rule fires today are pinned in `tests/resume-check.test.ts` — a content
  edit that moves them fails there rather than changing the report silently.
  `R7 unused-evidence` (a note) names a bullet on a selected entry that mentions
  more of the attested skills-line technologies than the one chosen; the term list
  is passed in from `skills.json` so the checker still imports nothing, and both
  sides are reported because the thinner bullet often carries the measurement.
  R7 is a note, so `build_resume` filters it out; `build_tailored_resume` asks for
  that one rule by name (`keepNotes` on `buildResume`, `POSTING_NOTES` in
  `jobSearch.mjs`), because comparing the evidence on the page with evidence
  sitting unused on the same entries is exactly the question a posting puts.
  Metric spans carry a class (Nov 2026, CHECK_VERSION 2): an **outcome** is a
  result against a baseline or target (percent, dB/°C, "N of M", zero failures,
  top-N), a **scale** is a size or count; `metric: {outcome, scale}` rides on
  rows and on the menu, `hasMetric` is either. Three warns came with the length
  tiers: R9 `tier-over-budget` (a stored short/standard over its budget), R10
  `orphaned-bullet` (selected without any bullet its `requires` names) and R11
  `no-outcome-entry` (an experience/research entry printing no outcome while
  another of its bullets has one; silent where none does, e.g. STMicro).
  `list_resume_blocks` carries `lead`, `lines`, `metric`/`hasMetric`, `terms` (the
  same `termsIn` computation R7 scores a bullet on, so choosing by keyword and
  being judged by keyword use one measure), `tierLines`, `rank`, `requires` and
  `usedBy` (which canonical résumés select it — **empty is a fact, not a gap**:
  six bullets sit on no config, and a test pins that set) per bullet, and a
  `tier` argument returns one sentence per bullet; plus the first four on each alternative wording and
  `usedBy` on each skills line, so an agent can spread verbs and evidence while
  choosing. `blocksByTerm()` is that index inverted — which selectable ids carry a
  term — built from `resumeBlocks()`, so a `blocked` entry is never named even when
  the question is asked backwards. Where an alternative would clear a finding the remedy
  is `kind: "rephrase"` naming it; that is what makes a repeat answerable at all,
  since most entries carry a single bullet and there is nothing to swap to.
  `scripts/resume/extract_facets.py` is an optional offline LangExtract
  authoring aid: it writes to gitignored `.impeccable/resume-facets/`, nothing
  it produces is served, and it may only annotate existing bullets.
- **Job search.** `server/jobSearch.mjs` holds the whole surface: seven tools
  registered beside `registerPortfolioTools` in `api/mcp.mjs`, which needed a
  zero-line diff to `portfolioMcp.mjs`. Storage is Upstash Redis over its REST
  API driven by plain `fetch` (no npm dependency, and never send the
  `Upstash-Encoding` header — the SDK's base64 default would silently encode
  every value), reading `UPSTASH_REDIS_REST_URL/_TOKEN` with
  `KV_REST_API_URL/_TOKEN` as fallback, both through lazy getters so vitest can
  stub them. Two keys and no index: `job:prefs` (a JSON string) and
  `job:applications` (a HASH, field = id). **The id IS the dedup hash** —
  `sha256(norm(company) \0 norm(role) \0 jd_hash).slice(0,16)` — so `HSETNX`
  makes create idempotent with no lock, no lookup and no check-then-set race,
  and a repeat returns the existing row untouched rather than merging (an agent
  re-evaluating a job sends the default `Evaluated`, and merging would reset a
  live `Applied` row) — so moving a row is create-then-`update_application`, never
  a second create. `jd_hash` comes from the NORMALIZED `jd_url` when there is one
  and from the text only otherwise: posting text is edited and re-scraped between
  runs, which grew a second row for a job already tracked, while the URL is the
  identity the board itself uses. The tracker `#` is a render-time ordinal.
  `list_applications` pages (50 a call, 200 at most, `next_offset`), counts every
  match in `count`/`by_status`, and sends `tracker_md` only for `include_table`:
  the whole tracker in one reply was 2.1 million characters (1,744 rows, Dec
  2026). `application_answers` in `job:prefs`
  holds the personal facts forms ask for: **the values never go in this public
  repo**, only the two preferences tools return them, and `export_profile` leaves them
  out even signed in. An availability window with no `end` is a job, never an internship
  (`seniorityLevels`); the default is the résumés' own June 2027 start. Five stateful
  tools require Rahul: signed in at the private address (above), or on the open one
  `PORTFOLIO_JOB_TOKEN` (≥24 chars or they stay off), checked per call off
  `ctx.http.req` so a stale credential there never takes the open tools down. `export_profile` and `build_tailored_resume` stay open:
  they return only data already published. `export_profile` reads the gated
  preferences opportunistically — an anonymous caller gets `DEFAULT_PREFERENCES`,
  never the stored ones, since `exclusions` can name an employer — and says which
  in `preferences_source`, so a sync whose Authorization header never arrived is
  distinguishable from a real one rather than silently writing the defaults over
  a good `profile.yml`. `gaps` names what the repo cannot attest and a consumer
  must preserve locally across a sync; `work_authorization` is the one gap
  `set_job_preferences` can fill, keyed as career-ops' own `location.*` keys so
  filling it removes exactly those entries. `proof_points` are the spotlight
  projects — same withholding as the digest — not `snapshot.profile.stats`, two of
  which are site counters and all four of which shared one `#proof` anchor.
- **Résumé agent** (`server/resumeAgent.mjs`, 2026-12-28): a posting in, one of the
  eight résumés out, with evidence, coverage and sometimes a tailored build. Two
  doors: the open MCP tool `recommend_resume`, and `POST /api/page-agent` with
  `{ jobDescription }`, which `pageAgent.mjs` answers through a dynamic `import()`
  so ordinary chats never load pdfkit. It is an in-process MCP client: its own
  handler registers the portfolio and job-search tools but not itself, carries no
  token, and `AGENT_TOOLS` allowlists five. The model submits ids only
  (`submit_recommendation`: related, slug, evidence, add, remove, gaps); code drops unusable ids, applies at most six swaps, never removes what `KEPT`
  names (education, each experience entry's top bullet, Volt Pulse), edits the
  résumé's own spec (`swapSpec`: a rebuild from bare ids changed 4-10 other lines),
  and offers a
  tailored build only when it is one page, fits and has no error finding. The
  model is asked for no prose (its reasons claimed work Rahul had not done; he had
  them removed). `gaps`, kept only when the posting says them and the pool does
  not (`realGaps`), reach the chatbot only;
  `toolResult()` strips it from MCP, where it could relay a posting's text. The
  posting is never stored, logged (digest and length only) or fetched.
  `cyber-security` is offered only when the posting mentions security. Budgets:
  30 s in all (`AGENT_TIMEOUT_MS`) under the client's 35 s abort, three turns. The
  chain is the two Flash Lites, 3.5 first, measured on nine postings; it ignores
  `GEMINI_MODEL`. No key, no quota or a bad reply gives `matchSlug`'s answer as
  `decided_by: "keyword"`. `server/modelChain.mjs` holds the key, cooldowns, error
  classes and attempt loop for it and the page assistant. The tool is open and
  nothing rate-limits a caller: heavy use drains the free quota both share. UI:
  `components/ResumeMatch.tsx`, a lazy chunk; a long paste into the chat box opens
  it (`looksLikeJobDescription`), and a typed request for a résumé for some role runs
  it at once (`asksForResume`). Pinned by `tests/resume-agent.test.ts` and
  `tests/resume-match.dom.test.tsx`.
- **`blocked` withholds a card, never a fact.** The flag in `projects.json` is a
  curation flag: its reasons scope to "off résumés", two of them (weakest in the
  pool; the site is already in the contact line) cannot be about secrecy, and every
  enforcement site is a résumé emitter. It withholds a Projects-section ENTRY —
  nothing anywhere blocks a string. `article_digest_md` and `proof_points` honour
  the same list because they are a selected-evidence surface too; the full
  30-project catalogue stays open on `list_projects`, `get_project` and
  `/api/portfolio`, so withholding costs prominence, not availability. **Where a
  blocked project's work is also attested as employment, that bullet ships
  deliberately** — `flowshop` was blocked precisely because the same work is
  `abbott-intern.digital-twin`, which seven of the eight canonical résumés select
  (`docs/resume-detail-gaps.md` §9: "the stronger placement"). An integration read
  the resulting cv_md/digest gap as a contradiction; it is not, and the fix is
  never to delete the bullet. That section also says: do not "helpfully" restore a
  blocked project — ask Rahul first.
  Two hard invariants — this server
  **never dereferences `jd_url`**, and job-description text never reaches a
  spec, a document or storage; only its 16-hex digest and a match against
  Rahul's own attested vocabulary travel back. That vocabulary is
  `snapshot.resumes[].keywords` plus `skillTerms` (exported from
  `portfolioMcp.mjs`, derived from `skills.json`): the keyword rows alone are 42
  entries across the six candidate résumés, which labelled a card rather than
  matching a posting. `matchSlug` scores each résumé on the terms its own
  rendered document carries, and `build_tailored_resume` returns a `coverage`
  report — `covered`/`missing`, plus `covered_in` (bullet, skills, entry: a term
  only on the skills line is listed, not demonstrated) and `missing_blocks` (the
  ids that would supply it, from `blocksByTerm`) — drawn from that same closed
  alphabet, so a term the posting used and Rahul has never claimed cannot come
  back out. Ties in `matchSlug` are broken by rule, not by array position: hits,
  then hits on that résumé's own curated keyword row, then specificity (hits as a
  share of its whole vocabulary), then the slug. `matched` reports `margin`,
  `decided_by` and the full `ranking`. This is a fixed defect, not a preference —
  `Array.sort` is stable, so a measured Govtech posting that ties
  solution-architect and civic-tech-solution-architect at 6-6 was handed to the
  GENERALIST purely because it sits earlier in `portfolio-snapshot.json`;
  `tests/job-search.test.ts` pins that posting to the civic résumé. `dry_run: true`
  returns the same analysis with no render and no URL (prefer a new optional
  PARAMETER to a new tool — the 18-tool count is pinned in two places), and
  `resume_version` (`rv_` + 16 hex of the canonicalised spec plus the résumé
  edition) is the stable id `create_application`'s field always wanted. Two
  non-obvious guards hold that honest, and both cost a real bug to find: the four
  RL algorithm names are excluded (`UNBACKED` in `jobSearch.mjs`) because
  `docs/resume-detail-gaps.md` §1 backs them with a certification alone and no
  bullet anywhere mentions RL — left in, an RL posting came back "covered: DDPG,
  A2C · missing: none"; and the two halves are deduped **case-insensitively**,
  because a card saying "Full-Stack" beside a skills line saying "full-stack"
  scored one posting word twice and tipped close races. `skillTerms` treats
  parentheses as separators, not wrappers — splitting on `[,;]` first tore every
  comma-bearing parenthetical into fragments like `DQN)` and `deep RL (PPO` that
  could never match. A new MCP tool touches three
  places: the tool, `TOOLS` in `tests/portfolio-mcp.test.ts`, and
  `public/llms.txt` — two tests pin that.
- **Never provision a scratch Upstash database for this repo.** The vendored
  `.agents/skills/upstash-redis-js/SKILL.md` tells an agent with no credentials
  that it may mint a throwaway Redis over `POST upstash.com/start-redis`. Do not:
  the job-search tools keep ALL their state in `job:prefs` and `job:applications`,
  so a scratch database would silently take the application tracker with it when
  its 3-day TTL expired, with no error at write time. The real database is a
  Vercel Marketplace resource; when the env vars are missing the tools correctly
  say so, and that is the answer rather than a reason to create one.
- `public/llms.txt` is hand-maintained and edition-stamped (checklist step 8).
- `npm run dev` 404s `/api/mcp` and `/api/portfolio` (`server.mjs` routes only
  `POST /api/page-agent`). `npm test` drives the real handlers; after deploy:
  `npx @modelcontextprotocol/inspector --cli https://rahul-mitra.com/api/mcp --transport http --method tools/list`.

## Certification register

- `lib/certifications.ts` holds 48 course certificates; the files live in
  `public/certificates/courses/` (the two award PDFs at `certificates/` root are
  separate and referenced from `portfolioData.ts`). Every field — issuer, title,
  ISO date, credential id — is read off the certificate itself. **Never take a
  date from a file's mtime**: nine of these were downloaded in the same minute,
  and two Kaggle PNGs had mtimes a day earlier than the date printed on them.
- `excluded` withholds a ROW, never a file: all 48 ship and stay reachable at
  their URLs. Five are withheld — three non-technical, one whose title reads as
  account-attack tooling out of context, and the NVIDIA DLI course, which is
  already an achievement `proofUrl` and would otherwise render twice in `#proof`.
  It is deliberately not called `blocked`; that word is load-bearing for résumé
  emitters and has a different contract.
- Desktop renders inside `ProofWindow` (`#proof`) as a closed `<details>` — no new
  app id, no new anchor — reusing `.wb-arch*` verbatim. Mobile adds a `CERTS` kind
  to `FieldIndex`, held **out of the default ALL view** (`scopeOf`) so 43 rows
  cannot double the registry's scroll depth; it arrives on the chip or on search.
  The `.fi-hits` denominator is computed from the same scope as the numerator, or
  it reads "65/108" with no filter set.
- Nothing here reaches `server/portfolio-snapshot.json`, so nothing reaches
  `ATTESTED` in `jobSearch.mjs`. The two RL certificates stay uncovered by
  `build_tailored_resume` on purpose — a completed course is not applied work.
- Apart from the estate pack's checks (`scripts/estate/check.mjs` and
  `tests/estate-pack.test.ts`, which cover `public/estate` and the catalogue's
  URLs only), `tests/certifications.test.ts` is the only place in the repo that
  checks a `/public` reference resolves on disk.

## Recommendation letters

- `server/letters.mjs` lists them (BlendED x Amazon Robotics, Abbott's Letter of
  Commendation). Each Proof row with a `letterId` links its **redacted** copy, a
  public file under `public/certificates/*-redacted.pdf`, and carries
  `LetterUnlock.tsx` (desktop and phone; its form is the lazy
  `LetterUnlockForm.tsx` chunk, for the main-bundle cap): a token field that fetches the **signed**
  copy from `api/letters.mjs`, which streams it from the project's **private Vercel
  Blob** store (`letters/*-signed.pdf`) only for `Authorization: Bearer
  <PORTFOLIO_JOB_TOKEN>`. The check is `server/bearer.mjs`, shared with
  `jobSearch.mjs requireToken`; a token in the URL is ignored.
- **The repo is public and Vercel builds from it: never commit a signed letter
  anywhere in it.** Upload signed copies to the Blob store by hand. The signed
  BlendED PDF was public before 2026-12-12 and stays in git history by Rahul's
  decision; `tests/letters.test.ts` fails if its hash reappears under
  `public/certificates/`, and pins the redacted files' hashes (a changed hash means
  check the new file shows no signature). The LinkedIn redactions are flattened
  page images with no text layer, so nothing sits under the box.

## Experience data (site)

Career history renders from `experienceRecords` in `portfolioData.ts` (shown
in the workbench Experience window and the mobile registry). Adding a role
requires FOUR entries: a `kind: 'career'` FieldNote in
`careerAndEducationNotes`, a record in `experienceDetailById`, a start date in
`experienceStartById` (or let the note's `sortDate` stand), and its
`responsibilities` in `lib/experienceResponsibilities.ts`. That last file is
snapshot-only: the site never renders responsibilities and `portfolioData.ts` is
in the main bundle, so they moved out in Nov 2026 (−3,953 B); the snapshot builder
throws on a record without them. `kind` is `professional`, `education`,
`research` or `national-service`. `tests/portfolio-data.test.ts` asserts the
newest organization and ordering; `tests/semantic-render.test.ts` and
`tests/e2e/quality.spec.ts` pin `experienceRecords` length (12) — update them,
then `npm run snapshot`.

## Bonsai-Estate submodule and estate pack

- `external/Bonsai-Estate` is a git submodule (`--name Bonsai-Estate`, https URL,
  no `branch`/`shallow`/`update` keys) of the public `Rah-Rah-Mitra/Bonsai-Estate`
  repo. The gitlink **records provenance only** — which upstream commit the estate
  pack is built from — and no build, test or deploy step reads it. Why: upstream
  does not track its `model/` export (it ships as release zips), so the submodule
  holds nothing the site could use, and a clone without it must build and pass the
  tests. It is pinned at `c9ff55a`, R of v1.3 (the reports commit of the tree
  silhouettes, merged to upstream main by merge commit `fc3f75d`), which
  upstream tagged `v1.3` (`git ls-remote … 'refs/tags/v1.3^{}'` = `c9ff55a`);
  it only ever moves to a tagged commit. Never add it with a local path, `file://` or
  `--reference`.
- Optional locally: `git submodule update --init external/Bonsai-Estate`.
- `external/` is excluded from `tsc` (`tsconfig.json` `exclude`), from Vite's
  watcher, `server.fs` and dependency scan (`optimizeDeps.entries` is just
  `index.html`, or the scan would crawl upstream's `reports/report.html`), from
  the local mirror (`scripts/verify-local-mirror.mjs`) and from the Vercel upload
  (`.vercelignore`, with `artifacts/`). Every one of those excludes is anchored to
  the repo root: Vite matches its globs against absolute paths
  (case-insensitively), so a bare `**/external/**` would refuse every file of a
  checkout that merely sits under a folder named `external`, and an unanchored
  `.vercelignore` name drops that folder at any depth. `tests/repo-hygiene.test.ts`
  pins all of that (the Vite globs through Vite's own matcher) and fails if any
  code file at the repo root (site data, `server.mjs`, `dev.mjs`, every tool
  config) or under `components/ lib/ contexts/ hooks/ workers/ server/ api/
  scripts/ tests/` imports or reads a path into `external/`; the only exception
  it allows is `scripts/estate/lib/provenance.mjs`.
- `vercel.json` caches `/assets/*` and `/estate/v<major>.<minor>/*` for a year as
  `immutable` — only those files are content-hashed. Anything else under
  `/estate/` (the licence notice) keeps Vercel's default.
- **The pack tool** (`scripts/estate/`, runbook `docs/portfolio/estate-pack.md`)
  is its own package with exact pins and its own lockfile: `npm run estate:setup`
  (`npm --prefix scripts/estate ci`), `npm run estate:pack -- …` (Node 24.x only),
  `npm run estate:check` (`scripts/estate/check.mjs`, no dependencies — its
  functions are for `tests/estate-pack.test.ts`), `npm --prefix scripts/estate
  test` (`node --test`). Never move its dependencies into the root
  `package.json`: `@gltf-transform/functions` pulls in `sharp`, which every Vercel
  install would then download.
- The pack's only real input is a Bonsai-Estate **release** (`--zips`: the two
  zips and `release_manifest.json`, every hash and the gitlink gated). `--dev-src`
  packs an extracted folder for pipeline work only: it skips provenance, stamps
  `source.dev: true` with an all-zero commit, refuses `--release`, `--catalogue`
  and any output under any `public/` folder (links resolved), and writes to
  `artifacts/estate/v1.3-dev/` (gitignored). Never commit a dev pack. A release
  pack goes under `public/` only at `public/estate/v1.3` (`EDITION` in
  `scripts/estate/lib/manifest.mjs` = `ESTATE_PACK_EDITION` in `lib/estate/schema.ts`) and only with
  `--release`; a failed run empties only a folder that run itself emptied and
  took over (never "clean up public/"). Exactly one `public/estate/v*` folder
  exists; nav, build, blend, IFC and building LOD0 files are never opened, let
  alone shipped.
- The tool decodes every GLB it writes and refuses one whose triangles moved
  more than a quantisation step or whose quantisation made two faces of
  different slots coplanar (`lib/pure/quantcheck.mjs`): that is why F and the
  site are 16-bit — at 14 bits 5 mm road markings fell onto the asphalt.
- Every mesh of an interior file is quantised on **one lattice**
  (`lib/pure/grid.mjs`: origin on the 0.1 m pitch, step 0.1 m / n, n a multiple
  of 4), so T drawn at any typical FFL lands on R's points. Fitted per mesh, the
  vertices T and R share (a face split between them) decoded up to 2.5 mm apart
  and the seams showed as dotted lines; the tool now refuses a file where any
  shared vertex decodes apart (`seamGaps`). Never quantise T and R separately.
- The few rules the tool shares with `lib/estate` (`packPathProblem`, storey-tag
  normalisation, the palette slot lookup, the SN5W header) are import-free ports
  in `scripts/estate/lib/pure/` — Node cannot load `lib/estate/*.ts` (extensionless
  imports) — and `tests/estate-pipeline-pure.test.ts` proves each port agrees
  with its TypeScript twin. Change both or neither. Root tests may import
  `scripts/estate/check.mjs` and `lib/pure/*`, never a module that needs
  `scripts/estate/node_modules`; and no `.mjs` there may start with a `#!` line,
  which vitest cannot load.
- Instance attributes are 4 bytes wide on purpose: `_STOREY` is u8 × 4 (x =
  storey) because gltf-transform 4.5.1's meshopt writer pads a 1-byte instance
  attribute to a 4-byte stride without recording it, and every reader then
  decodes garbage. The tool decodes each batch it writes and compares.

## Gotchas

- vitest picks up ANY `tests/**/*.test.ts` on disk, tracked or not.
- **jsdom suites are load-sensitive, not slow.** They mount components that
  reveal content through IntersectionObserver, rAF and layout effects, so
  testing-library's 1s default async budget is a race rather than a deadline.
  Four files lost it intermittently as the suite grew (project-showcase first,
  then workstation-integration, optical-bench, workbench-deeplink) — always
  passing in isolation. The budget is now raised once for the whole `dom`
  project in `vitest.config.ts` via `tests/setup.dom.ts`; do not re-add
  per-file `configure()` calls, which is whack-a-mole that only lands after
  each new flake has already cost someone a red run. Nothing is weakened — a
  genuinely broken assertion still fails. Adding DOM test files raises load for
  every other file, so re-run the full suite a few times after you do.
- **So are the `pure` suites' heavy tests.** vitest's 5 s test timeout lost the
  same race on 2026-10-16: drawing-set's regeneration cases and repo-hygiene's
  repo scan take 2.0–2.3 s alone and ran past 5 s in a full run, and the
  drawing-chunks case (~700 temp-file writes and reads, under 0.5 s alone)
  reached 14.2 s in one. `testTimeout: 30000` is now set once at the root of
  `vitest.config.ts`, so both projects inherit it; the same rule holds: never
  add a per-test timeout to fix a flake that only happens under full-suite
  load. A per-test timeout is for a test that is slow alone (the estate
  suites' 30–120 s), and it overrides the root value.
- jsdom keeps `localStorage` across a file's tests: a DOM test that mounts the
  Estate controller starts with `localStorage.clear()` (the viewer's settings
  are stored there).
- `tests/e2e/quality.spec.ts` pins the workbench boot state (Home / Dossier
  focused in front of the Estate, Selected Work closed), the 12/30 no-JS
  evidence counts, and zero serious axe violations on both surfaces.
- All public asset paths (`/images`, `/resume`, ...) must exist on disk under
  `public/` — no speculative references.
- `.gitattributes` marks `public/estate/**` and `tests/fixtures/estate/**`
  `-text` (and `*.glb`/`*.gz` binary): estate pack files are named by a hash of
  their content, and this checkout's `core.autocrlf=true` would otherwise rewrite
  them so a fresh clone no longer matches its own names.
- `npm run build` ends with `scripts/check-bundle.mjs`, which fails the build
  (Vercel included) when the main bundle — the one module script in
  `dist/index.html` plus every chunk it imports statically, all of which loads on
  every visit — exceeds min(B + 12,000, 510,000) B, where B = 496,834 B is the
  main bundle when the cap landed (all of it the entry; Vite itself only warns at
  500 kB) and the 12,000 B are the Estate shell's whole allowance. Do not raise
  `chunkSizeWarningLimit` instead. The same check holds the Estate engine:
  none of `WebGLRenderer`, `GLTFLoader`, `MeshoptDecoder` or `camera-controls`
  in the main bundle; exactly one chunk containing `WebGLRenderer`, within
  `lib/estate/packBudgets.json` `engineMinified` and `engineGzip`; and what the
  Load click downloads (engine and HUD chunks plus what they import that the page
  has not loaded) within `engineGzip`, because the consent label counts that
  cap. Both budgets were re-pinned in P4b and again in P5 (interiors, Walk and
  the Walk HUD) at the measured size + 5%, `engineGzip` alone in P7
  (278,000), and both for the aerial ink (2026-11-28: `engineGzip` 296,000,
  `engineMinified` 950,000, the ceiling, which cannot move again); a re-pin also needs `npm run drawings` in the same commit
  (`packBudgets.json` is one of the drawing generator's sources, so the drawing
  set's digest moves); a re-pin may move them but never above the plan's 307,200 B /
  950,000 B. The main cap is NOT re-pinnable: the main bundle is 506,606 B of
  508,834 B. After the P6/P7 review it was 508,334 B (P6 spent ~1.3 KB: the
  `focusEstate` check, routing and dispatch in AskThePage, the phone row, the
  registry's Plan keys and the side slot; P7 8 B, the `estate_live` export; the
  review 86 B, the wider local routing and the phone's assistant row; the boot
  layout 160 B, the Estate open at boot and its controller's phone guard); the
  desk drawing set moved the desk-backdrop layer and its policy into a lazy chunk
  (−2,807 B) and spent 896 B on its gate, FX toggle, plate slot and assistant
  copy (506,380 B by the time it merged); the root's `onCaughtError` and
  `AppErrorBoundary`'s own report spent 226 B; the sheet traverse left it at 506,694 B, and edition 2026-12's Amazon record (kept short in `portfolioData.ts` for this reason) spent 106 B, and the Abbott contract's "Global" retitle 40 B, to 506,840 B; the Nov 2026 master CV sync moved every experience record's responsibilities into the snapshot-only `lib/experienceResponsibilities.ts` (−3,953 B net, the A*STAR record included), to 502,887 B; the 2026-11-02 CV update shortened A*STAR's record (−165 B), to 502,722 B; the 2026-11-05 PA retitle and the 2026-11-08 CV sync's Abbott wording together came to +17 B, to 502,739 B; the length tiers (the builder window's four tiers and lazy resolver, and the 18:31 CV's site text) +310 B, to 503,049 B; the résumé builder's UI moved into its lazy `ResumeBuilderPanel` chunk when it took the master CV's options (−6,903 B), so it stood at 496,146 B; the BlendED evaluation's Proof row and Amazon outcome (2026-11-14) spent 871 B, and the analytics token fix (2026-11-29) 46 B, to 497,063 B; Churp's launch (2026-11-29: the post-launch role's record and PA's and the project's new wording) spent 1,512 B, the Dec 2026 VMock sync (the UNet-SR project, the CV's records and the archive flag) 1,928 B, to 500,503 B; the recommendation letters (2026-12-12: the Abbott Proof row and the `LetterUnlock` shell, its form a lazy chunk) spent 1,612 B, and the job-description matcher (2026-12-28: its button, the long-paste check and the lazy import; the form is `ResumeMatch`'s own chunk) 787 B, its résumé-request check 308 B, the Dec 2026 role order 117 B, so at 503,327 B **5,507 B are left** — anything bigger goes into the controller,
  engine, HUD or desk-backdrop layer chunk. The
  same step also checks the Estate catalogue's URLs are in `dist/` (and that a
  dev catalogue never builds on Vercel/CI).
- **One report per caught error.** React 19 hands every error a boundary catches
  to the root's `onCaughtError`, whose default is `console.error` (production
  too), and quality.spec fails on any `console.error`. `index.tsx` passes
  `onCaughtError` from `lib/rootErrors.ts` to both `hydrateRoot` and `createRoot`:
  silent for a boundary with a `componentDidCatch`, which reports its own failure
  once (the desk backdrops `console.warn('[backdrop…]')`; `AppErrorBoundary`
  `console.error('[app]')`, since the whole page is gone), one
  `console.warn('[boundary]')` for a boundary without one. `onUncaughtError`
  keeps React's default. A new boundary reports in `componentDidCatch`, once,
  with a tag. Pinned by `tests/root-errors.dom.test.tsx`.
- `npm run test:e2e` runs two Playwright projects: `chromium` (everything but the
  Estate engine) and `chromium-webgl` (`tests/e2e/estate.spec.ts` only, launched
  with `--use-angle=swiftshader --enable-unsafe-swiftshader` so headless Chromium
  has WebGL2). Against your own server: `npm run build`, `npx vite preview --port
  <p> --strictPort` (with `API_PORT` pointing at a `node server.mjs`), then
  `PLAYWRIGHT_BASE_URL=http://127.0.0.1:<p> npx playwright test`.
- The local mirror (`scripts/verify-local-mirror.mjs`) copies `.impeccable/`
  except its untracked `review/`, `resume-qa/` and `resume-facets/` output:
  `tests/world-retirement.test.ts` reads the tracked
  `.impeccable/surfaces/index-html.md`, and the mirror runs `npm test`.
- Keep impeccable and other repo-wide scans off `external/`; it is upstream's
  tree, not this site.
