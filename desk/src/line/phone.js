/**
 * THE PHONE, SKETCHED — the bench's phone and the OS Shae built on it, drawn
 * in the line's ink and written in Shae's hand, to pick up and play with.
 *
 * The desk has a 3D Pixel you unlock and open apps on: a dumb-phone launcher,
 * grey on black — "log" (what the kernel saw today), "assistant" (everything
 * held until later), "notes", "about". This is that, as a drawing: tap to
 * unlock, tap an app, tap the bar at the bottom to go back (or, from the
 * launcher, to lock it again). Every word is the bench's own (bench/copy.js
 * OS), and what's illustrative still says so ("an illustrative day", "the
 * idea, sketched — not a shipped feature").
 *
 * The clock and the log run on the visitor's own time, as the desk's do.
 */

import { rng } from '../core/rng.js';
import { el, svg, inkRect } from './dom.js';

const WIDTH = 210;
const HEIGHT = 420;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

/** An illustrative day up to `hour`: when the phone was picked up, and when an app was opened. Seeded. */
export function illustrativeDay(hour, seed = 'line:phone:day') {
    const random = rng(seed);
    const pickups = [];
    const opens = [];
    for (let h = 7 + random() * 0.5; h < hour; h += 0.2 + random() * 0.55) {
        pickups.push(h);
        if (random() < 0.85) opens.push(Math.min(hour, h + random() * 0.08));
    }
    return { pickups, opens };
}

function logView(os, now) {
    const hour = now.getHours() + now.getMinutes() / 60;
    const { pickups, opens } = illustrativeDay(hour);
    const x = (h) => 6 + (h / 24) * 148;
    const ticks = [
        ...pickups.map((h) => svg('line', { x1: x(h).toFixed(1), x2: x(h).toFixed(1), y1: 6, y2: 26, class: 'tick' })),
        ...opens.map((h) => svg('line', { x1: x(h).toFixed(1), x2: x(h).toFixed(1), y1: 16, y2: 26, class: 'tick is-open' }))
    ];
    return el('div', { class: 'line-phone-view', 'data-view': 'log', hidden: true },
        el('p', { class: 'line-phone-heading' }, os.log.heading),
        svg('svg', { viewBox: '0 0 160 44', class: 'line-phone-timeline', 'aria-hidden': 'true' },
            svg('line', { x1: 6, x2: 154, y1: 26, y2: 26, class: 'axis' }),
            ...ticks,
            svg('line', { x1: x(hour).toFixed(1), x2: x(hour).toFixed(1), y1: 2, y2: 30, class: 'now' }),
            svg('text', { x: 6, y: 41 }, '00'),
            svg('text', { x: 148, y: 41 }, '24')),
        el('p', {}, os.log.total(pickups.length)),
        el('p', {}, os.log.opened(opens.length)),
        el('p', { class: 'line-phone-small' }, os.log.illustrative));
}

function assistantView(os, now) {
    const until = now.getHours() < 18 ? '6pm' : '9am';
    const details = el('ul', { class: 'line-phone-details', hidden: true },
        ...os.assistant.sources.map((source) => el('li', {}, source.detail)));
    const toggle = el('button', { type: 'button', class: 'line-phone-button', 'aria-expanded': 'false' }, os.assistant.release);
    toggle.addEventListener('click', () => {
        const open = details.hidden;
        details.hidden = !open;
        toggle.textContent = open ? os.assistant.hold : os.assistant.release;
        toggle.setAttribute('aria-expanded', String(open));
    });
    return el('div', { class: 'line-phone-view', 'data-view': 'assistant', hidden: true },
        el('p', { class: 'line-phone-heading' }, os.assistant.heldUntil(until)),
        el('p', {}, os.assistant.calm),
        el('ul', { class: 'line-phone-sources' }, ...os.assistant.sources.map((source) => el('li', {},
            el('span', {}, source.name), el('span', {}, String(source.count))))),
        toggle,
        details,
        el('p', { class: 'line-phone-small' }, os.assistant.sketch));
}

function aboutView(os) {
    return el('div', { class: 'line-phone-view', 'data-view': 'about', hidden: true },
        el('p', { class: 'line-phone-heading' }, os.about.name),
        el('p', {}, os.about.line),
        el('p', { class: 'line-phone-small' }, os.about.logging(true)));
}

/**
 * @param {{ label: string, unlock: string, home: string, os: object, note: string }} block
 * @returns {{ element: HTMLElement }}
 */
export function createPhone(block, { now = () => new Date() } = {}) {
    const { os } = block;
    const random = rng('line:phone');
    const time = now();
    const clock = `${pad(time.getHours())}:${pad(time.getMinutes())}`;
    const date = `${DAYS[time.getDay()]} ${time.getDate()} ${MONTHS[time.getMonth()]}`;

    const lock = el('button', { type: 'button', class: 'line-phone-lock', 'aria-label': `${clock}, ${date}. ${block.unlock}` },
        el('span', { class: 'line-phone-time', 'aria-hidden': 'true' }, clock),
        el('span', { class: 'line-phone-date', 'aria-hidden': 'true' }, date),
        el('span', { class: 'line-phone-hint', 'aria-hidden': 'true' }, block.unlock));
    const APPS = ['log', 'assistant', 'notes', 'about'];
    const launcher = el('ul', { class: 'line-phone-apps', hidden: true },
        ...APPS.map((id) => el('li', {}, el('button', { type: 'button', 'data-app': id }, os.apps[id]))));
    const views = {
        log: logView(os, time),
        assistant: assistantView(os, time),
        notes: el('div', { class: 'line-phone-view', 'data-view': 'notes', hidden: true }, el('p', {}, block.note)),
        about: aboutView(os)
    };
    const bar = el('button', { type: 'button', class: 'line-phone-bar', 'aria-label': block.home, hidden: true });

    const screen = el('div', { class: 'line-phone-screen' }, lock, launcher, ...Object.values(views), bar);
    const body = svg('svg', { class: 'line-phone-body', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'aria-hidden': 'true' },
        svg('path', { d: inkRect(WIDTH, HEIGHT, 30, random), class: 'outline' }),
        svg('path', { d: inkRect(46, 9, 4.5, random, { jitter: 0.4, step: 5, inset: 0.8 }), class: 'notch', transform: `translate(${(WIDTH - 46) / 2} 14)` }));
    const root = el('div', { class: 'line-phone', role: 'group', 'aria-label': block.label, dataset: { state: 'locked' } }, body, screen);

    function show(state) {
        root.dataset.state = state;
        lock.hidden = state !== 'locked';
        launcher.hidden = state !== 'home';
        for (const [id, view] of Object.entries(views)) view.hidden = state !== id;
        bar.hidden = state === 'locked';
        const focusable = state === 'locked' ? lock : state === 'home' ? launcher.querySelector('button') : bar;
        if (root.contains(document.activeElement)) focusable?.focus({ preventScroll: true });
    }

    lock.addEventListener('click', () => show('home'));
    launcher.addEventListener('click', (event) => {
        const app = event.target.closest?.('[data-app]')?.dataset.app;
        if (app) show(app);
    });
    bar.addEventListener('click', () => show(root.dataset.state === 'home' ? 'locked' : 'home'));

    return { element: root, show };
}
