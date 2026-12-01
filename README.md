# shaeantoine.io

My personal website: a 3D model of my real desk. Instead
of a page of sections, the things on the desk are the content. The screen says
hello and has a map of the desk (plus a few small apps). A photo box holds my
working life, a workbench my hardware projects, a stack of papers my research,
the badge on the lamp my day job. A receipt printer prints my contact details.
On a phone it's a different site, **One Line**: my stories in my own handwriting,
with a single ink line drawing itself behind them as you scroll, which turns out
at the end to be a portrait of me.
Plain JavaScript and Vite; the only runtime dependency is three (and the phone
site doesn't load it).

## Running it

```
cd desk
npm install
npm run dev        # the site, with hot reload
npm run build      # → desk/dist/, what gets deployed
npm run preview    # serve desk/dist/ locally
npm test           # vitest
```

`render.yaml` deploys it to Render as a static site: Render runs
`cd desk && npm ci && npm run build` and publishes `desk/dist`.

## How it's put together

```
desk/
├── index.html          the page: header ("← back", "Before you go →"), canvas, hint line, loading veil
├── src/
│   ├── boot.js         the entry: picks the site (site.js) and loads only that one
│   ├── site.js         who gets which: phones get the line, everything else the desk
│   ├── main.js         the desk's boot and router: builds the room, mounts the modules, maps #hash routes to them
│   ├── style.css       the page's styles
│   ├── core/           what every module shares: ctx (context.js), camera, motion, canvas text
│   │                   and handwriting (draw.js), fonts, palette, paper, URL flags, the layout hook
│   ├── modules/        one folder per thing you can walk up to (routes in brackets)
│   │   ├── monitor/    the screen (#monitor): "Hello" (photo, about, map of the desk), Catch The Dot,
│   │   │               walk.py, MLX, Apple, Trash, and the "now" sticky
│   │   ├── box/        the photo box (#box): prints, clippings and memos, in chapters by year
│   │   ├── bench/      the workbench (#bench): the EEG breadboard, the phone and its OS, the parts drawer
│   │   ├── paper/      the papers (#paper): front pages and margin notes
│   │   ├── printer/    the receipt printer (#printer): contact details and a receipt of the visit
│   │   ├── badge/      the current badge on the lamp (#badge)
│   │   └── props/      the lamp, keyboard, mug and its steam (not routes)
│   ├── scene/          the 3D room: renderer, lighting, materials, render-on-demand, canvas painters
│   ├── loaders/        model and texture loading, the preloader
│   ├── cursor/         the pointer and the desk mouse that echoes it
│   ├── content/        the room's base layout (deskObjects.js), the data it is built from, and the
│   │                   work history the box and badge read (works/, lanyard.js)
│   ├── media/          photos and front pages used on prints and papers
│   └── line/           the phone site, One Line (below)
├── assets/             Vite's public dir: models, textures, poster art, the Shae Hand font
└── scripts/            the model, image and portrait pipelines (below)
```

- **Words** live in each module's `copy.js` (the monitor's home page is
  `desk/src/modules/monitor/copy.js`; the receipt's contact details are
  `desk/src/modules/printer/copy.js`). The phone site reads the same files, so
  an edit shows up on both.
- **A module** is one object with `mount`, `go`, `leave` and friends; the
  contract, lifecycle and routing rules are documented in
  `desk/src/core/contract.js`.
- **The base layout** (`desk/src/content/deskObjects.js`) is the room as first
  built; `desk/src/core/layout.js` takes out what the modules replace and
  applies their overrides.
- **Handwriting** is Shae Hand, a font traced from photos of my own writing
  (`desk/assets/fonts/`), declared in `desk/src/style.css`.

## On phones: One Line

Phones (a finger as the main pointer, and a screen whose shorter side is at most
600 px) get `desk/src/line/` instead of the room; tablets and computers get the
desk.

```
desk/src/line/
├── main.js             builds the page, measures it, draws each frame on scroll, the address bar, the final screen's thread
├── stories.js          the stories, built from the desk's copy.js files (so the words are never copied)
├── copy.js             each card's paragraph (mine, or drafts from my notes and the desk's copy, sources noted) and the phone's own words
├── choreography.js     scroll position → how much line is drawn, the camera, the pull-back, each story's stretch
├── render.js           draws a frame of the line (Canvas 2D); the opening, from my name to below the screen, is drawn once and scrolls with the page
├── world.js            mid-page, the line on tiles that Safari moves itself (the camera is a scroll-driven CSS animation); only the tile at the pen is redrawn
├── cards.js            a story → its card (galleries swipe sideways); phone.js: the phone, sketched
├── sketches.js         the EEG trace, in the line's ink; dom.js: small DOM helpers
├── routes.js           the desk's URLs, understood here: #box/amazon opens the same story on either site
├── path.js             the line's file format, arc-length maths, and its lead-in from my name
└── portrait.json       the line itself (generated — see Assets)
```

Everything on screen is a function of the scroll position, so scrolling back
rewinds the line. `window.__line` has `ready`, `frame()`, `layout()`,
`stories()`, `scrollFor(id)`, `select(i)` and `go(id)` for debugging.

## URL switches

| switch | what it does |
|---|---|
| `?still=1` | screenshot mode: no intro, every transition instant, fixed clock and visit numbers, timers parked |
| `?film=1` | everything animates, but with a fixed clock, so a recording is the same every time |
| `?motion=1` | animate even when the system asks for reduced motion |
| `?now=2026-09-25T21:40` | fix the clock (what the receipt, the phone and the menu bar show) |
| `?time=morning\|day\|evening\|night` | the room's lighting preset |
| `?lamp=on\|off` | force the desk lamp |
| `?steam=0` | leave the mug's steam out |
| `?site=line\|desk` | force the site: `line` is the phone site (how to see it on a Mac), `desk` the room |
| `?tier=phone\|desktop` | force the desk's device tier. `phone` is what touch-first devices get anyway: a lighter renderer and smaller textures, to fit in a phone's memory |
| `?perf` | a small performance readout |

`window.__desk` is there for debugging and tests: `go('#box/amazon')`,
`route()`, `states()` (every deterministic state the modules declare),
`settled()` and `ready`.

## Assets

`desk/art-src/`, `desk/models-src/` and `desk/textures-src/` hold the
unprocessed sources and are not committed; the scripts turn them into
`desk/assets/`.

- `npm run assets:models` — compress `models-src/*.glb` (`scripts/optimize-models.sh`)
- `npm run assets:images` — poster art and the room's surface textures (`scripts/optimize-images.sh`)
- `scripts/measure-models.mjs` — the bounding box of each model in `models-src/` at the size the
  room places it; the measurements behind the numbers in `deskObjects.js`
