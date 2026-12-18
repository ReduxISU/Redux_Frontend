# Redux Frontend

**An alternative frontend to the Redux computational complexity knowledgebase.**

This is a standalone Next.js web client for the [Redux backend](https://github.com/ReduxISU/Redux), independent of the existing [Redux_GUI](https://github.com/ReduxISU/Redux_GUI) — the same relationship [Redux_VR](https://github.com/ReduxISU/Redux_VR) already has to the backend. It's being built to match a new design (a faceted catalog/browse experience with a Home page and a Problem Detail page), with its own repo per director request rather than as an addition to `Redux_GUI`.

## Status: catalog UI built and running against the real backend

The Home page (search + 8-facet sidebar + card grid), the Problem Detail page (a workbench: the picture in the middle, a command bar to Solve or Reduce above it, and Details / Instance / Result panels opened from a rail), and the reduction-network graph page are all built and wired to the real Redux backend via the same-origin proxy. Solvers' "Run" and Verifier's "Verify" call the backend live (not canned output), and the Visualizations/Reductions diagrams support direct-manipulation editing, not just static rendering. See "Planned Features" below for what's real-backend-driven today versus still covered by the local tag overlay.

## Planned Features

- **Home page** — browse the full problem catalog. A search bar filters by problem name (e.g. "3-SAT"), and a sidebar provides faceted filtering across **8** tag categories: Problem Type, Problem Variant, Complexity Class (classical and quantum classes), Solver Type, Solver Complexity, Reduction Type, Reduction Cost, and Visualization Type. (Computational Model was dropped in #353: it had no backend source and barely narrowed the list.) Selections combine with OR within a facet and AND across facets, with live per-value match counts and removable "active filter" chips.
- **Card grid** — each problem's name, complexity badges, solver-type badges, Problem Type tag, and a status icon at a glance, matching the approved design mockup.
- **Problem Detail page** (`/[problem]`), redesigned as a workbench in #229: a title row (name and tags), a rail of panel buttons (**Details**: description, input, output, source, contributors; **Instance**: the instance as editable text; **Result**: the last run's answer plus a Verify box), a command bar (the instance, Edit, a Solve | Reduce switch with the Solver or To / Using dropdowns, and Run), and the picture pane (what drew the picture, a Visualization Type dropdown, step controls and a legend). Before Run the picture shows the instance's default view. On phones and tablets the rail becomes bottom tabs and panels open as a bottom sheet.
- **Real backend data wherever the backend already supports it.** Every sidebar filter's values, and every tag label and description, come from the backend's `Navigation/TagVocabulary` (ReduxISU/Redux#1102); the frontend keeps no copy of them (#354). The one exception is Visualization Type, whose picture types are still listed in `data/taxonomy.js` until the backend sends them (ReduxISU/Redux#841). The [tag reference](/tags) lists every value for contributors. Likewise, the name and one-line explanation of each kind of reduction gadget (Bounds, Edge rules, ...) come from the backend's `Navigation/GadgetKinds` (ReduxISU/Redux#1104), not from a frontend list.
- **Live interaction.** Solvers' "Run" and Verifier's "Verify" call the real backend (with staleness handling, cancellation, and distinguishable error states for unreachable/timeout/too-large/rate-limited requests) rather than returning fixed output. The instance's base picture supports direct-manipulation editing (drag-to-reorder, drag-to-retime, right-click menus, depending on the visualization type), and a run's picture plays through the shared step-playback scrubber, rather than rendering a static image. A problem whose declared data includes a runtime/result still shows that until a live run replaces it.
- **Site chrome** — top nav bar ("REDUX" wordmark, Home/Help/Contribute), a dynamic problem-count tagline on Home (e.g. "N catalogued problems across complexity classes, solvers, and visualizations"), and a `/` keyboard shortcut to focus the search bar. **Help and Contribute are chrome only for v1** — visible in the nav, but either linking out to `Redux_GUI`'s existing Help/Contribute pages or inert placeholders, not real content built fresh in this project.
- **Accessibility (explicit v1 requirement, not a later pass):** every interactive element gets a unique `id` — `Redux_GUI` has a known bug where all six of its dropdowns share `id="search-bar"`, breaking screen-reader labeling, and this project deliberately avoids repeating it. Drag interactions inside visualizations need a keyboard-operable alternative, not just pointer/touch (`@dnd-kit`'s `KeyboardSensor`).
- **Responsive layout (required for v1).** The mockup itself is desktop-only — there's no mobile design to match. This means following standard responsive patterns (a collapsing sidebar, a card grid that reduces columns at narrower widths) and making reasonable layout calls where no mockup exists to check them against, rather than a pixel-accurate mobile translation of the desktop design.

## Setup and Run

These instructions start a real dev server running the full catalog UI described above.

### Prerequisites

- [Node.js](https://nodejs.org/en/download) 24 or newer (Active LTS as of when this was set — see `package.json`'s `engines` field)
- The [Redux backend](https://github.com/ReduxISU/Redux) running, or use the default `.env.local` setting to point at the live production backend instead (see below)

### Environment variables

The app needs one environment variable, `REDUX_BASE_URL`, telling it which Redux backend to talk to. **This applies no matter how you run the app** — local dev, a production build, or Docker all read the same value, just supplied a different way for each (see each section below). It's read by the API proxy (`pages/api/redux/[...path].js`), which every page's data and every live Run/Verify call goes through.

For local dev and production builds, here's exactly how to set it up:

1. **Copy the example file** in the project root to create your own local copy:

   ```bash
   cp .env.example .env.local
   ```

   (On Windows PowerShell: `Copy-Item .env.example .env.local`)

2. **Open `.env.local`** in a text editor. You'll see two options, already explained in comments inside the file:
   - The **default** line points at the **live production Redux backend** — real data, and you don't need to run anything else. If you just want to see the app working, leave this as-is and skip to step 3.
   - A **commented-out local option** below it, for when you're also running the [Redux backend](https://github.com/ReduxISU/Redux) yourself (e.g. its devcontainer on port `27000`). Only use this if you know you need it — if you're not sure, use the default.

3. **Save the file.** Next.js automatically loads `.env.local` for both `npm run dev` and `npm run build`/`npm start` — no other configuration step is needed, and you don't need to restart anything except the dev server if it was already running when you created the file.

Docker doesn't use `.env.local` at all — it's passed in as a `-e` flag on `docker run` instead, shown in the Docker section below.

One optional variable, `NEXT_PUBLIC_REDUX_API_DOCS_URL`, sets the Swagger page the Help and Contribute pages link to. Leave it unset to link the production API's docs. It is read at build time, so changing it takes a rebuild (for Docker, `--build-arg NEXT_PUBLIC_REDUX_API_DOCS_URL=<url>` on `docker build`).

**Common mistakes to avoid:**

- The file must be named exactly `.env.local` (not `.env.example.local`, not `.env`) — Next.js only auto-loads specific filenames, and `.env.local` is the one meant for your own machine.
- `.env.local` is intentionally in `.gitignore` — it should never be committed. If `git status` shows it as a new file, something's wrong; stop and ask before committing it.
- Don't remove the trailing slash (`/`) at the end of the URL.
- If pages load but show no data, this is almost always the first thing to check: open `.env.local` and confirm `REDUX_BASE_URL` is set to one of the two provided values (uncommented, not both).

### Local development

Needs `REDUX_BASE_URL` set up per "Environment variables" above.

```bash
git clone https://github.com/ReduxISU/Redux_Frontend.git
cd Redux_Frontend
npm install
npm run dev
```

### Production build

Also needs `REDUX_BASE_URL` set up per "Environment variables" above.

```bash
npm run build
npm start
```

### Docker

`REDUX_BASE_URL` is supplied at container start, not via `.env.local`:

```bash
npm run build
docker build -t redux_frontend .
docker run -it --rm -p 3000:3000 -e REDUX_BASE_URL=https://redux.isu.edu/api/redux/ --name redux_frontend redux_frontend
```

## Related repositories

- **Backend API:** [Redux](https://github.com/ReduxISU/Redux)
- **Existing frontend:** [Redux_GUI](https://github.com/ReduxISU/Redux_GUI)
- **VR frontend:** [Redux_VR](https://github.com/ReduxISU/Redux_VR)
- **Quantum solver service:** [quantumsolver](https://github.com/ReduxISU/quantumsolver)
- **Build/CI tooling:** [Redux_Build_System](https://github.com/ReduxISU/Redux_Build_System)

## Technology

Next.js / React / MUI (matching `Redux_GUI`'s stack for consistency across the org's frontends), `@dnd-kit` for drag-to-reorder/editing, `d3-force` for graph layout, Playwright for end-to-end tests.

## License

BSD 3-Clause — see [LICENSE](./LICENSE). See [CONTRIBUTING.md](./CONTRIBUTING.md) before submitting a pull request.
