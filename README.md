# Rahul Mitra — Field Workbench

Production: [rahul-mitra.com](https://rahul-mitra.com/)

An evidence-first engineering portfolio spanning software systems, AI and perception, operations research, solution architecture, 3D, civic work, and responsible security. On desktop it is a blueprint workbench of draggable windows; on mobile, one searchable registry. Experience, projects, outcomes, resumes, and contact paths are prerendered semantic HTML; the labs, the FX panel and the AI assistant are optional layers beside them.

## Run locally

Prerequisites: Node.js 20+.

```powershell
npm install
npm run dev
```

`external/Bonsai-Estate` is a git submodule that pins a commit of [Bonsai-Estate](https://github.com/Rah-Rah-Mitra/Bonsai-Estate) for provenance only; no build, test or deploy step reads it, so fetching it is optional: `git submodule update --init external/Bonsai-Estate`.

The Vite app runs at `http://127.0.0.1:5173` and proxies `/api/page-agent` to `http://127.0.0.1:5174`. Set `GEMINI_API_KEY` or `GOOGLE_API_KEY` in `.env.local` for the private assistant endpoint. Never expose model keys through a `VITE_` variable.

Models can read the site without a browser: `/api/mcp` is a public MCP endpoint (tools listed in `public/llms.txt`) and `/api/portfolio` returns the same data as JSON. Most tools are open; the job-search ones (preferences and the application tracker) are mine and need my sign-in, at `/api/mcp-private` (setup: `docs/portfolio/mcp-sign-in.md`). The MCP tools also build résumés: an agent selects from approved blocks and `/api/resume` renders the PDF, DOCX or Markdown from a spec carried in the URL, in the NUS CDE style my own CV uses or in the older Harvard one. A deterministic checker rides along, reporting repeated opening verbs, repeated sentence frames and unquantified bullets against the block ids they sit on; `npm run resume:lint` runs the same rules over the content pool itself. `recommend_resume` hands a job description to a small Gemini agent that is itself a client of these tools: it picks a ready-made résumé, sometimes swaps a few approved blocks, and falls back to a keyword matcher when the model is unavailable. The assistant panel offers the same agent as "Match a job description". `npm run dev` serves `/api/resume` and `/api/page-agent` only; `npm test` exercises every handler directly.

## Verify

```powershell
npm test
npm run test:e2e
npm run media:check
npm run estate:check
npm run build
```

Vite/esbuild can fail to resolve the UNC workspace path on Windows. For a production build, mirror the repository to a local drive (excluding `.git`, `.claude`, `node_modules`, and generated output), run `npm ci` and `npm run build` there, then verify the Vercel preview.

## ComfyUI and media

Start ComfyUI on `http://127.0.0.1:8188`, then use:

```powershell
npm run comfy:smoke
npm run comfy:field-media
npm run media:encode
npm run media:check
```

Reproducible prompts, seeds, workflow inputs, output hashes, model hashes, and license notes live in [`workflows/comfyui`](workflows/comfyui). Model weights and user-level MCP credentials are intentionally excluded from Git. See [`workflows/comfyui/README.md`](workflows/comfyui/README.md) for Claude Code and optional Codex MCP setup; restart those clients after changing their user configuration.

## Labs and effects

The labs are synthetic portfolio-site experiments, not professional project experience. Each runs a real model and shows its numbers as text:

- **Camera Lab:** one synthetic camera and checkerboard read through four models (pinhole intrinsics with Brown–Conrady distortion, pose and the board homography, thin-lens depth of field, rectified stereo), plus a seeded Zhang calibration with Levenberg–Marquardt refinement.
- **Systems Lab:** a mechanism bench drawn with planar projective geometric algebra; a three-machine permutation flow shop on seeded synthetic jobs (Johnson, CDS and NEH against the exhaustive optimum and Taillard's lower bound); and a matter.js drop test that strikes or pulls stacks of the site's own skill names.
- **Estate:** Sample Town N5, a generated sample HDB neighbourhood (not a real town or HDB's own plans) built as federated IFC4X3 by [Bonsai-Estate](https://github.com/Rah-Rah-Mitra/Bonsai-Estate): twelve blocks, a multi-storey car park and a hawker centre. The window opens on a still render and a text registry of the fourteen buildings; on a desktop allowed heavy assets it loads a three.js viewer to orbit the estate, fly to a building, read a storey as a plan cut, or walk in through its void deck, stairs and lifts, with detail and interiors streamed as you get closer. `/?app=world-3d&estate-bench=1` runs its benchmark route by itself and logs a JSON report to the console and `window.__estateBench`. Under Save-Data, reduced motion or `?mode=scan` it waits for a click, and the button says how much it will download.
- **Desk drawing set:** on by default on the desktop, Sample Town N5's site plan, floor plans, exploded axonometric, stacked block and aerial view are drawn on the desk's grid behind the windows from the committed estate pack (`npm run drawings` regenerates them; `docs/portfolio/desk-drawing-set.md`). It holds one finished still under Save-Data or reduced motion, waits behind the boot windows on a laptop until DESK, and leaves the plain grid under `?mode=scan`.
- **FX panel:** Pause all motion, opt-in sound cues, the drawing set's switch, and two desk backdrops that are off by default: an N-body gravity field solved by a fast multipole method in a worker, and a WebGL2 stable-fluids smoke.

The separate OpenCV/C-RADIO/BiRefNet SLAM study remains unpublished and cannot delay the core experience.

## Licence

The site's code is MIT ([`LICENSE`](LICENSE)). The Estate model data under `public/estate/**` is not: it is CC BY 4.0, credited to Rahul Mitra and generated by Bonsai-Estate ([`public/estate/LICENSE.txt`](public/estate/LICENSE.txt)).
