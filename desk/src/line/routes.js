/**
 * Routes: the desk's URLs, understood by the phone site.
 *
 * Each story on the line answers to the desk route for the same thing
 * (#box/amazon, #paper, #printer …), and the phone keeps the address bar on
 * whichever story is being read. So a link copied on a phone opens the same
 * story on a laptop's desk, and a desk link opened on a phone lands on the
 * matching stop of the line — including desk things the phone leaves out
 * (Catch The Dot, the trash, walk.py), which land on their nearest neighbour.
 * Sub-paths (#box/amazon/back, #paper/drai/notes) resolve by their longest
 * known prefix.
 */

/** Each stop's own route (the one the address bar shows while it's read). '' = no hash: the top. */
const CANONICAL = Object.freeze({
    hello: '',
    amazon: '#box/amazon',
    'apple-intern': '#box/apple-intern',
    trophy: '#box/trophy',
    deloitte: '#box/deloitte',
    stanford: '#box/stanford',
    ite: '#box/ite',
    memos: '#box/puralink',
    research: '#paper',
    eeg: '#bench/eeg',
    phone: '#bench/phone',
    apple: '#badge',
    mlx: '#monitor/mlx',
    reveal: '#printer'
});

/** The desk's other routes, and where on the line they land. */
const ALIASES = Object.freeze([
    ['#desk/after', 'reveal'], // the room after a visit: the line after one
    ['#desk', 'hello'],
    ['#monitor', 'hello'], // the screen's home page (#monitor/readme/…) is the top
    ['#monitor/walk', 'hello'], // walk.py isn't on the phone
    ['#monitor/dot', 'apple-intern'], // nor Catch The Dot: its thread led to the intern project
    ['#monitor/note', 'apple-intern'],
    ['#monitor/apple', 'apple'],
    ['#monitor/trash', 'mlx'], // nor the trash: the day job's last story is next door
    ['#monitor/now', 'phone'], // "now" was the phone's question
    ['#box', 'amazon'],
    ['#box/intro', 'amazon'],
    ['#box/trail', 'amazon'],
    ['#box/ch-2022', 'amazon'],
    ['#box/ch-2023', 'apple-intern'],
    ['#box/ch-2024', 'stanford'],
    ['#box/fluency', 'memos'],
    ['#box/end', 'memos'],
    ['#bench', 'eeg'],
    ['#badge/front', 'apple']
]);

const segments = (hash) => {
    let raw = String(hash ?? '').replace(/^#\/?/, '');
    try {
        raw = decodeURIComponent(raw);
    } catch {
        // keep it raw
    }
    return raw.split('/').filter(Boolean);
};

const TABLE = new Map();
for (const [id, hash] of Object.entries(CANONICAL)) if (hash) TABLE.set(segments(hash).join('/'), id);
for (const [hash, id] of ALIASES) TABLE.set(segments(hash).join('/'), id);

/** Every id a route can resolve to: the stories and 'reveal'. */
export const ROUTE_IDS = Object.freeze(Object.keys(CANONICAL));

/**
 * @param {string} hash e.g. '#box/amazon/back'
 * @returns {string|null} a story id, 'reveal', 'hello' for the top, or null if it means nothing here
 */
export function resolveHash(hash) {
    const parts = segments(hash);
    if (parts.length === 0) return 'hello';
    for (let length = parts.length; length > 0; length -= 1) {
        const id = TABLE.get(parts.slice(0, length).join('/'));
        if (id) return id;
    }
    return null;
}

/** A stop's own route ('' for the top). */
export function hashFor(id) {
    return CANONICAL[id] ?? '';
}
