/**
 * ONE LINE — the phone site's boot and scroll loop. See the README at the
 * repository root for what it is, and src/site.js for who gets it.
 *
 * The page is ordinary: Shae's name, then a column of story cards in normal
 * flow, scrolled natively. Behind it, one fixed canvas draws the line, which
 * starts at the tip of the name's last letter (measured here). How much of it
 * is drawn, from where and at what zoom is choreography.js's job, as a pure
 * function of scrollY.
 * On a phone, anything a page redraws or moves itself every frame stutters
 * while Safari's toolbar slides in or out (the page gets far fewer frames
 * then); what the browser moves for it doesn't. So the line is drawn in three
 * ways, each handing over to the next:
 *   - the opening (the name still on screen): the line moves exactly with the
 *     page, so it's drawn once, into a canvas that's part of the page;
 *   - the journey: Safari moves it (world.js: the camera is a scroll-driven CSS
 *     animation, the line sits on tiles, and only the tile at the pen redraws);
 *   - the pull-back, and the journey too where Safari can't run the camera: the
 *     fixed canvas, redrawn every frame (render.js).
 * This file builds the page, measures it, and on every scroll draws that
 * frame. It also keeps the address bar on the story being read (the desk's
 * own routes, so links work across both sites), and builds the final screen:
 * the portrait, the stories along a thread under it (tap one to light up its
 * stretch of the line, then "go back" to it), and the contact links.
 *
 *   window.__line   { ready, frame(), layout(), phase(), stories(), scrollFor(id), select(i), go(id) } for debugging.
 */

import './style.css';
import portrait from './portrait.json';
import { reducedMotion } from '../core/flags.js';
import { rng } from '../core/rng.js';
import { decodePath, withLeadIn } from './path.js';
import { createChoreography } from './choreography.js';
import { createLineRenderer } from './render.js';
import { cameraTrack, cameraCss, canRunCamera, createLineWorld } from './world.js';
import { STORIES, ENDING, storyIndex } from './stories.js';
import { renderStory } from './cards.js';
import { createSketch } from './sketches.js';
import { el, svg } from './dom.js';
import { resolveHash, hashFor } from './routes.js';
import { LINE_COPY } from './copy.js';

const FONT_WAIT_MS = 2500;
const VEIL_FADE_MS = 700; // src/style.css .loading-veil
/** A picked story's stretch lights up once the portrait is this far revealed. */
const HIGHLIGHT_FROM = 0.85;

const reduced = reducedMotion;
const root = document.documentElement;
root.classList.toggle('line-reduced', reduced);
document.body.classList.add('line-site');
document.title = LINE_COPY.title;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// index.html is the desk's page: keep the veil and the fallback, drop the room's chrome.
for (const id of ['site-header', 'desk-canvas', 'desk-object-label', 'focus-vignette', 'desk-overlay', 'desk-hint', 'desk-live']) {
    document.getElementById(id)?.remove();
}
const veil = document.getElementById('loading-veil');
const veilBar = document.getElementById('loading-veil-bar');

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const canvas = el('canvas', { class: 'line-canvas', 'aria-hidden': 'true' });
/** The opening (from the name to below the screen), drawn once as part of the page: see paintOpening. */
const openingCanvas = el('canvas', { class: 'line-opening', 'aria-hidden': 'true' });
/** How far past the bottom of the screen the opening reaches, so its end is never in sight (CSS px). */
const OPENING_MARGIN = 60;
/** The journey: tiles of line that Safari moves (world.js), and the stylesheet holding the camera's keyframes. */
const world = el('div', { class: 'line-world', 'aria-hidden': 'true' });
const cameraStyle = el('style', { id: 'line-camera' });

const rendered = STORIES.map((story) => renderStory(story));
const cardElements = rendered.map((r) => r.element);
/** The name on the first screen, and the empty marker just after its last letter. */
const { name: nameElement, nameEnd } = rendered[0];

/**
 * The tail of Shae Hand's "a" runs right along the baseline and ends at the
 * letter's advance (measured on the font itself: the tip is 0.002 em short of
 * the advance, 0.023 em above the baseline, heading +x, about 0.03 em thick —
 * the line's own weight at this size). The marker sits on the baseline at the
 * advance; the line starts a little way back inside the tail, so the two
 * strokes overlap instead of meeting end to end (which leaves a visible step).
 */
const TAIL = Object.freeze({ back: 0.03, up: 0.022 });

// The final screen: the stories along a thread under the portrait, the way back, the contacts.
const trailButtons = STORIES.slice(1).map((story, i) => el('button', {
    class: 'line-trail-stop',
    type: 'button',
    'aria-pressed': 'false',
    'data-index': String(i + 1)
}, story.label));
const trailLine = svg('svg', { class: 'line-trail-line', 'aria-hidden': 'true' });
const trailList = el('ol', { class: 'line-trail-stops' }, ...trailButtons.map((button) => el('li', {}, button)));
const trailScroll = el('div', { class: 'line-trail-scroll' }, trailLine, trailList);
const goLink = el('a', { class: 'line-go', href: './', hidden: true }, ENDING.trail.go, ' ', el('span', { 'aria-hidden': 'true' }, '→'));
const ending = el('section', { class: 'line-end', id: 'story-reveal', 'aria-labelledby': 'line-end-title', tabindex: '-1' },
    el('h2', { class: 'line-sr-only', id: 'line-end-title' }, ENDING.trail.heading),
    el('nav', { class: 'line-trail', 'aria-label': ENDING.trail.label }, trailScroll),
    el('p', { class: 'line-go-row' }, goLink),
    el('p', { class: 'line-contacts' }, ...ENDING.contacts.flatMap(([label, , href], i) => [
        i ? el('span', { class: 'line-contacts-dot', 'aria-hidden': 'true' }, ' · ') : null,
        el('a', { href, ...(href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {}) }, label)
    ])));

const main = el('main', { class: 'line-main', id: 'line-main' },
    openingCanvas,
    ...cardElements,
    el('div', { class: 'line-reveal', 'aria-hidden': 'true' }),
    ending);

document.body.prepend(canvas, world, main);
document.head.append(cameraStyle);

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

let path = null;
let renderer = null;
let openingRenderer = null;
let lineWorld = null;
try {
    path = withLeadIn(decodePath(portrait));
    renderer = createLineRenderer(canvas, path);
    openingRenderer = createLineRenderer(openingCanvas, path);
    if (canRunCamera()) lineWorld = createLineWorld(world, path);
} catch (error) {
    // The stories are the page; without the line they still read.
    console.error('[line] The line could not be set up; showing the stories without it.', error);
    canvas.remove();
    openingCanvas.remove();
    world.remove();
}

let chor = null;
let measured = null;
let sketches = [];
let canvasSize = { w: 0, h: 0 };
/** Whether the opening canvas holds the opening (it doesn't before layout, or without a 2D context). */
let openingReady = false;
/** Whether the journey's tiles and camera are set up for Safari to move (they aren't without scroll-driven animations). */
let worldReady = false;

function measure() {
    const width = root.clientWidth;
    // The small viewport (toolbars showing): stable while iOS's toolbars come and go.
    const height = root.clientHeight;
    const scrollY = window.scrollY;
    const cards = cardElements.map((node) => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top + scrollY, height: rect.height };
    });
    const last = cards[cards.length - 1];
    // The bottom of the page measured against the LARGE viewport (the canvas is 100lvh): always
    // reachable, and unmoved as iOS's toolbars come and go (window.innerHeight isn't).
    const large = canvas.isConnected && canvas.clientHeight > 0 ? canvas.clientHeight : window.innerHeight;
    return {
        viewport: { width, height, large },
        layout: {
            cards,
            reveal: { start: last.top + last.height - 0.3 * height, end: Math.max(0, root.scrollHeight - large) },
            endBlock: { height: ending.getBoundingClientRect().height },
            inset: { top: 0 },
            opening: measureOpening(scrollY)
        }
    };
}

/**
 * Where the line starts, in page px (undefined before layout): a little way back inside the tail of
 * the name's "a" (TAIL), and `until`, the scroll position by which the whole name has gone off the
 * top: the bottom of its box (its ink reaches only 0.01 em below the baseline; the box, 0.29 em).
 */
function measureOpening(scrollY) {
    const end = nameEnd?.getBoundingClientRect();
    if (!end || (!end.left && !end.top)) return undefined;
    const size = parseFloat(window.getComputedStyle?.(nameElement).fontSize) || 48;
    const box = nameElement.getBoundingClientRect();
    const baseline = end.top + scrollY;
    return {
        x: end.left - TAIL.back * size,
        y: baseline - TAIL.up * size,
        until: box.height > 0 ? box.bottom + scrollY : baseline + 0.3 * size
    };
}

/**
 * Draws the opening, once per layout: the line as it stands with the page at the top (frame 0's
 * pinned camera, in page px), from the name to where the pen will be when the name has gone, past
 * the bottom of the screen with the toolbars hidden. It's a canvas in the page, so the browser
 * scrolls it with the name until the fixed canvas takes over (draw).
 */
function paintOpening() {
    openingReady = false;
    if (openingRenderer && chor && measured?.layout.opening) {
        const height = Math.ceil(chor.opening.holdEnd + measured.viewport.large + OPENING_MARGIN);
        openingCanvas.style.height = `${height}px`;
        openingRenderer.resize(measured.viewport.width, height);
        openingReady = openingRenderer.draw({ ...chor.frame(0), s: chor.opening.sHold }, { nib: false });
    }
    openingCanvas.hidden = !openingReady;
}

/**
 * Sets the journey up for Safari to move: the camera's keyframes from where the name has gone to where
 * the pull-back begins, and the tiles, drawn to wherever the pen is now, but at least as far as the
 * opening reaches, so the handover from it shows nothing new.
 */
function paintWorld() {
    worldReady = false;
    if (!lineWorld || !chor) return;
    const from = chor.opening.holdEnd;
    const to = chor.revealStart;
    if (!(to > from + 1)) return;
    cameraStyle.textContent = cameraCss(cameraTrack(chor, { from, to }));
    lineWorld.reset(chor.zoom);
    lineWorld.drawTo(Math.min(chor.journeyEnd, Math.max(chor.opening.sHold, chor.frame(window.scrollY).s)));
    worldReady = true;
}

const sameMeasure = (a, b) => Boolean(a && b) && JSON.stringify(a) === JSON.stringify(b);

function rebuild() {
    const next = measure();
    if (sameMeasure(next, measured) && chor) return false;
    const widthChanged = !measured || measured.viewport.width !== next.viewport.width;
    // A turned phone reflows every card: remember the story being read, to come back to it.
    const reading = chor && measured && widthChanged ? chor.storyAt(window.scrollY) : null;
    measured = next;
    if (path) chor = createChoreography({ path, layout: next.layout, viewport: next.viewport });
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (renderer && (w !== canvasSize.w || h !== canvasSize.h)) {
        renderer.resize(w, h);
        canvasSize = { w, h };
    }
    if (widthChanged) for (const sketch of sketches) sketch.controller.resize();
    paintOpening();
    paintWorld();
    drawTrailLine();
    if (reading !== null && chor) {
        navigatingTo = null;
        window.scrollTo({ top: chor.scrollFor(reading), behavior: 'auto' });
    }
    return true;
}

// ---------------------------------------------------------------------------
// The trail: the stories along a thread, under the portrait
// ---------------------------------------------------------------------------

/** 0 = nothing picked; otherwise an index into STORIES (the opening screen, 0, isn't on the trail). */
let selected = 0;

/** The thread itself: one wavering ink line through a dot above each name, ending in an arrowhead. */
function drawTrailLine() {
    const width = Math.max(trailList.scrollWidth, trailScroll.clientWidth);
    const centres = trailButtons.map((button) => button.offsetLeft + button.offsetWidth / 2);
    if (!centres.length || !(width > 0)) return;
    const y = 10;
    const random = rng('line:trail');
    const start = centres[0] - 28;
    const end = centres[centres.length - 1] + 34;
    let d = `M${start.toFixed(1)} ${y}`;
    let x = start;
    for (const c of [...centres, end]) {
        d += ` Q${((x + c) / 2).toFixed(1)} ${(y + (random() * 2 - 1) * 2.4).toFixed(1)} ${c.toFixed(1)} ${y}`;
        x = c;
    }
    d += ` M${(end - 7).toFixed(1)} ${y - 5} L${end.toFixed(1)} ${y} L${(end - 7).toFixed(1)} ${y + 5}`;
    trailLine.setAttribute('width', String(Math.ceil(width)));
    trailLine.setAttribute('height', '20');
    trailLine.setAttribute('viewBox', `0 0 ${Math.ceil(width)} 20`);
    trailLine.replaceChildren(
        svg('path', { d, class: 'thread' }),
        ...centres.map((c, i) => svg('circle', { cx: c.toFixed(1), cy: y, r: 3.6, class: i + 1 === selected ? 'is-selected' : '' }))
    );
}

/** Picks a story on the trail (0 to clear): its stretch of the portrait lights up, and "go back" appears. */
function select(index) {
    selected = index > 0 && index < STORIES.length ? index : 0;
    trailButtons.forEach((button, i) => {
        const on = i + 1 === selected;
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('is-selected', on);
    });
    trailLine.querySelectorAll('circle').forEach((dot, i) => dot.classList.toggle('is-selected', i + 1 === selected));
    const story = STORIES[selected];
    goLink.hidden = !selected;
    if (selected) {
        goLink.href = hashFor(story.id) || './';
        goLink.dataset.go = story.id;
        goLink.setAttribute('aria-label', ENDING.trail.goTo(story.label));
        trailButtons[selected - 1].scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
    schedule();
}

trailList.addEventListener('click', (event) => {
    const button = event.target.closest?.('.line-trail-stop');
    if (!button) return;
    const index = Number(button.dataset.index);
    select(index === selected ? 0 : index);
});

// ---------------------------------------------------------------------------
// Each frame
// ---------------------------------------------------------------------------

let scheduled = false;
let shownStory = -1;
/** A scroll we started (go): until it lands, the address is already right and mustn't be rewritten. */
let navigatingTo = null;
let addressTimer = 0;
/** Which of the three draws the line now ('opening', 'journey' or 'canvas'), and whether the fixed canvas holds a frame. */
let phase = null;
let lineDrawn = false;

function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(draw);
}

function draw() {
    scheduled = false;
    if (!chor) return;
    const y = window.scrollY;
    if (navigatingTo && (Math.abs(y - navigatingTo.y) < 2 || performance.now() > navigatingTo.until)) navigatingTo = null;
    const frame = chor.frame(y);
    // The opening canvas while the name is on screen (the page scrolls it: nothing to redraw); then the
    // tiles Safari moves, only the pen's redrawn; from the pull-back on, the fixed canvas, every frame.
    const next = openingReady && y <= chor.opening.holdEnd ? 'opening' : worldReady && y < chor.revealStart ? 'journey' : 'canvas';
    if (next !== phase) {
        phase = next;
        openingCanvas.style.visibility = phase === 'opening' ? '' : 'hidden';
        world.style.visibility = phase === 'journey' ? 'visible' : 'hidden';
    }
    if (phase === 'journey') lineWorld.drawTo(frame.s);
    if (phase === 'canvas') {
        const highlight = selected && frame.reveal >= HIGHLIGHT_FROM ? chor.stretches[selected] : null;
        lineDrawn = Boolean(renderer?.draw(frame, { highlight }));
    } else if (lineDrawn) {
        renderer?.clear();
        lineDrawn = false;
    }
    drawSketches();
    syncAddress(frame.story);
}

function drawSketches() {
    const height = root.clientHeight;
    for (const { canvas: sketchCanvas, controller } of sketches) {
        const rect = sketchCanvas.getBoundingClientRect();
        if (rect.bottom < -80 || rect.top > height + 80) continue;
        // From its top entering the lower part of the screen to its top reaching the upper third.
        controller.draw((height * 0.9 - rect.top) / (height * 0.55));
    }
}

const urlFor = (hash) => hash || `${window.location.pathname}${window.location.search}`;

/**
 * Keeps the address bar on the story being read — the desk's route for it, so the link
 * works on both sites. Written once the scroll rests, not at every story a flick passes:
 * Safari refuses (throws) past ~100 history calls in 30 s. Never during a scroll we
 * started ourselves: that one already set the address it's heading to.
 */
function syncAddress(index) {
    if (navigatingTo || index === shownStory) return;
    shownStory = index;
    clearTimeout(addressTimer);
    addressTimer = setTimeout(() => {
        if (navigatingTo) return;
        const id = shownStory >= STORIES.length ? 'reveal' : STORIES[shownStory].id;
        const hash = hashFor(id);
        if ((window.location.hash || '') === hash) return;
        try {
            history.replaceState(history.state, '', urlFor(hash));
        } catch {
            // Rate-limited: the address catches up at the next story.
        }
    }, 250);
}

// ---------------------------------------------------------------------------
// Going places: "go back", Back, the pinch
// ---------------------------------------------------------------------------

function indexOf(id) {
    return id === 'reveal' ? STORIES.length : storyIndex(id);
}

/** Scroll to a story (or the reveal). The line follows: forward draws, back rewinds. */
function go(id, { smooth = !reduced } = {}) {
    const index = indexOf(id);
    if (index < 0 || !chor) return;
    const top = chor.scrollFor(index);
    clearTimeout(addressTimer);
    shownStory = index;
    navigatingTo = { y: top, until: performance.now() + (smooth ? 1500 : 100) };
    window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
}

/** Moves focus (and a screen reader) to where a link went, without scrolling a second time. */
function focusStory(id) {
    const index = indexOf(id);
    const target = index >= STORIES.length ? ending : cardElements[index];
    try {
        target?.focus({ preventScroll: true });
    } catch {
        // Very old engines without focus options: the scroll still happened.
    }
}

/** A link's own way there: scroll, then push the destination's route (so Back returns), then focus it. */
function follow(id) {
    if (indexOf(id) < 0) return;
    go(id);
    try {
        history.pushState(null, '', urlFor(hashFor(id)));
    } catch {
        // Rate-limited: the scroll already happened, which is what matters.
    }
    focusStory(id);
}

document.addEventListener('click', (event) => {
    const link = event.target.closest?.('[data-go]');
    if (!link) return;
    event.preventDefault();
    follow(link.dataset.go);
});

// Back, Forward, or an edited address. popstate covers fragment changes too; also listening
// to hashchange would handle Back twice (and the second could undo the first).
window.addEventListener('popstate', () => {
    const id = resolveHash(window.location.hash);
    if (!id) return;
    go(id);
    focusStory(id);
});

// Two fingers closing, at the page's own scale, jump to the end (the pull-back). Passive
// listeners only, so the browser's zoom (people need it) is never taken away.
let pinch = null;
const spread = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
window.addEventListener('touchstart', (event) => {
    navigatingTo = null; // the visitor's own scroll now: let the address follow it again
    pinch = event.touches.length === 2 ? { start: spread(event.touches), fired: false } : null;
}, { passive: true });
window.addEventListener('touchmove', (event) => {
    if (!pinch || pinch.fired || event.touches.length !== 2) return;
    if ((window.visualViewport?.scale ?? 1) > 1.01) {
        pinch = null; // zooming in to read: the browser's, not ours
        return;
    }
    if (spread(event.touches) < pinch.start * 0.65) {
        pinch.fired = true;
        if (chor && window.scrollY < chor.revealStart) follow('reveal');
    }
}, { passive: true });
window.addEventListener('touchend', (event) => {
    if (event.touches.length < 2) pinch = null;
}, { passive: true });

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function wait(ms) {
    return new Promise((resolve) => { setTimeout(resolve, ms); });
}

async function fontsLoaded() {
    if (!document.fonts) return;
    await Promise.race([
        document.fonts.load('400 22px "Shae Hand"').catch(() => null).then(() => document.fonts.ready),
        wait(FONT_WAIT_MS)
    ]);
}

/** How many of the page's font faces have loaded so far (it only ever goes up). */
function loadedFaces() {
    let count = 0;
    document.fonts?.forEach?.((face) => {
        if (face.status === 'loaded') count += 1;
    });
    return count;
}

function hideVeil() {
    if (!veil) return;
    if (veilBar) veilBar.style.transform = 'scaleX(1)';
    veil.classList.add('fading');
    setTimeout(() => { veil.hidden = true; }, reduced ? 0 : VEIL_FADE_MS);
}

async function start() {
    await fontsLoaded();
    rebuild();

    sketches = rendered.flatMap((r) => r.sketches).map(({ canvas: sketchCanvas, block }) => {
        try {
            return { canvas: sketchCanvas, controller: createSketch(sketchCanvas, block) };
        } catch (error) {
            console.error(`[line] The ${block.name} drawing failed; its card shows without it.`, error);
            return null;
        }
    }).filter(Boolean);

    // Measure again now the drawings exist (their canvases have CSS heights, so this should be a
    // no-op — but a deep link must jump with the layout as it is, not as it was).
    rebuild();

    // Open where the address says (a desk link, a reload, a shared story).
    const id = resolveHash(window.location.hash);
    if (id && id !== 'hello') go(id, { smooth: false });

    window.addEventListener('scroll', schedule, { passive: true });
    let queued = false;
    const onResize = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            if (rebuild()) schedule();
        });
    };
    window.addEventListener('resize', onResize);
    if (typeof ResizeObserver === 'function') new ResizeObserver(onResize).observe(main);
    // A face that arrives after FONT_WAIT_MS reflows the name: measure again, and draw the opening from
    // its new end. Only when a face has really loaded, though: each event re-measures the page, so
    // events that change nothing mustn't be able to turn into a loop.
    let facesLoaded = loadedFaces();
    document.fonts?.addEventListener?.('loadingdone', () => {
        const now = loadedFaces();
        if (now <= facesLoaded) return;
        facesLoaded = now;
        if (rebuild()) schedule();
    });

    draw();
    hideVeil();
    return { ok: Boolean(chor), stories: STORIES.length };
}

const ready = start().catch((error) => {
    console.error('[line] The opening failed; showing the stories as they are.', error);
    hideVeil();
    return { ok: false, error: String(error) };
});

window.__line = {
    ready,
    frame: () => chor?.frame(window.scrollY) ?? null,
    layout: () => measured,
    /** Which of the three draws the line now ('opening', 'journey', 'canvas'), and the journey's tiles. */
    phase: () => ({ phase, worldReady, tiles: lineWorld?.tiles.size ?? 0, drawn: lineWorld?.drawn ?? null }),
    stories: () => STORIES.map((story) => story.id),
    /** Where a story (or 'reveal') sits: the scroll position go() would take you to. */
    scrollFor: (id) => (chor ? chor.scrollFor(indexOf(id)) : null),
    select: (index) => select(index),
    go: (id, options) => ready.then(() => go(id, options))
};
