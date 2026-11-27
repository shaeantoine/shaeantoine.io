/**
 * THE STORIES ON THE LINE, in order.
 *
 * Each card is what you can see — its photos, or the thing to play with — then
 * one paragraph of plain sentences in Shae's voice, and a quiet role · date line
 * (Shae's notes, 2026-11-26: full sentences, nothing else, one colour). The
 * paragraphs are in ./copy.js (the Amazon one is Shae's own; the rest are
 * drafts built only from facts in the desk's copy, sources noted there). Images
 * and the phone's own words still come from the desk.
 *
 * WHAT'S HERE. The working life from 2022 to 2024 (Amazon, without a photo; the
 * Apple internship; the hackathon; Deloitte, two photos side by side; Stanford;
 * ITE; the two NextGen memos, side by side with what happened next), the
 * research in one sideways row (three papers, all Dalyell Scholars work), the
 * hardware Shae built (the real EEG board and phone, each with a sketch to play
 * with), then the day job: Apple, and Shae's open-source work on MLX.
 *
 * SHAPES. A story is { id, title, label, blocks }. `label` is its name on the
 * thread under the final portrait. Blocks are what cards.js draws:
 *   photo {media, alt}          a print, taped down
 *   gallery {label, panels}     a sideways-scrolling row of images: {media, alt, typeset?}
 *   prose {text}                the paragraph
 *   meta {text}                 the quiet line: role · dates
 *   locked {label}              the window Shae can't open
 *   scope {readout}             the EEG trace, driven by a finger
 *   phone {…}                   the phone, sketched, to unlock and open
 */

import { PRINTS, ITE, MEMOS } from '../modules/box/copy.js';
import { READOUT, OS, PHONE_NOTE_TEXT } from '../modules/bench/copy.js';
import { PAPERS } from '../modules/paper/copy.js';
import { APPLE, WELCOME } from '../modules/monitor/copy.js';
import { COPY as RECEIPT } from '../modules/printer/copy.js';
import { LINE_COPY } from './copy.js';
import { hashFor } from './routes.js';

const WORDS = LINE_COPY.stories;

/** A card's paragraph and quiet line, from copy.js. */
const words = (id) => [
    { type: 'prose', text: WORDS[id].prose },
    ...(WORDS[id].meta ? [{ type: 'meta', text: WORDS[id].meta }] : [])
];

const cover = (id) => {
    const doc = PAPERS[id];
    return doc.cover.image
        ? { media: doc.cover.image, alt: doc.spokenCover }
        : { typeset: doc.cover.typeset, alt: doc.spokenCover };
};

const RAW = [
    {
        id: 'hello',
        kind: 'hello',
        title: LINE_COPY.name,
        label: LINE_COPY.name,
        // The first screen is Shae's name, with the line coming out of it. This is for screen readers.
        blocks: [{ type: 'prose', text: WELCOME.about.paragraphs[0] }]
    },
    {
        id: 'amazon',
        title: 'Amazon',
        label: 'Amazon',
        blocks: words('amazon')
    },
    {
        id: 'apple-intern',
        title: 'Apple, the internship',
        label: 'Apple intern',
        blocks: [{ type: 'photo', media: 'apple_intern_project', alt: `Photo: ${PRINTS['apple-intern'].date}` }, ...words('apple-intern')]
    },
    {
        id: 'trophy',
        title: 'The hackathon',
        label: 'hackathon',
        blocks: [{ type: 'photo', media: 'hackathon_champions', alt: WORDS.trophy.alt }, ...words('trophy')]
    },
    {
        id: 'deloitte',
        title: 'Deloitte',
        label: 'Deloitte',
        blocks: [
            {
                type: 'gallery',
                label: 'Deloitte, in photos',
                panels: [
                    { media: 'deloitte_office', alt: `Photo: ${PRINTS.deloitte.date}` },
                    { media: 'deloitte_event', alt: WORDS.deloitte.alt }
                ]
            },
            ...words('deloitte')
        ]
    },
    {
        id: 'stanford',
        title: 'Stanford',
        label: 'Stanford',
        blocks: [{ type: 'photo', media: 'stanford', alt: `Photo: ${PRINTS.stanford.date}` }, ...words('stanford')]
    },
    {
        id: 'ite',
        title: 'Inspire Tomorrow',
        label: 'ITE',
        blocks: [{ type: 'photo', media: 'ite_forbes_cover', alt: `${ITE.headline} (${ITE.meta})` }, ...words('ite')]
    },
    {
        id: 'memos',
        title: 'NextGen Ventures: the first two investments',
        label: 'NextGen',
        blocks: [
            {
                type: 'gallery',
                label: 'The two memos, and what happened next',
                panels: [
                    { media: 'memo_puralink', alt: MEMOS.puralink.typed },
                    { media: 'puralink_article_team', alt: `${MEMOS.puralink.clipping.headline} (${MEMOS.puralink.clipping.meta})` },
                    { media: 'memo_fluency', alt: MEMOS.fluency.typed },
                    { media: 'fluency_afr_clip', alt: `${MEMOS.fluency.clipping.headline} (${MEMOS.fluency.clipping.meta})` }
                ]
            },
            ...words('memos')
        ]
    },
    {
        id: 'research',
        title: 'Research',
        label: 'research',
        blocks: [
            { type: 'gallery', label: 'Three papers', panels: ['triangulations', 'pvsnp', 'drai'].map(cover) },
            ...words('research')
        ]
    },
    {
        id: 'eeg',
        title: 'The EEG board',
        label: 'EEG',
        // The board itself, then what it was, then the trace to play with.
        blocks: [{ type: 'photo', media: 'eeg', alt: WORDS.eeg.alt }, ...words('eeg'), { type: 'scope', readout: READOUT }]
    },
    {
        id: 'phone',
        title: 'The phone',
        label: 'phone',
        // The phone itself, then what Shae built for it, then the sketch to play with.
        blocks: [
            { type: 'photo', media: 'pixel_lineage', alt: WORDS.phone.alt },
            ...words('phone'),
            { type: 'phone', label: LINE_COPY.phone.label, unlock: LINE_COPY.phone.unlock, home: LINE_COPY.phone.home, os: OS, note: PHONE_NOTE_TEXT }
        ]
    },
    {
        id: 'apple',
        title: 'Apple, now',
        label: 'Apple',
        blocks: [{ type: 'locked', label: APPLE.line }, ...words('apple')]
    },
    {
        id: 'mlx',
        title: 'MLX',
        label: 'MLX',
        blocks: words('mlx')
    }
];

const deepFreeze = (value) => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const child of Object.values(value)) deepFreeze(child);
    }
    return value;
};

/** The stories, in the line's order. */
export const STORIES = deepFreeze(RAW.map((story) => ({ ...story, hash: hashFor(story.id) })));

const INDEX = new Map(STORIES.map((story, index) => [story.id, index]));

export function storyById(id) {
    return STORIES[INDEX.get(id)] ?? null;
}

export function storyIndex(id) {
    return INDEX.get(id) ?? -1;
}

/** After the last story: the portrait, the stories along a thread, and how to reach Shae (the receipt's details). */
export const ENDING = Object.freeze({
    id: 'reveal',
    hash: hashFor('reveal'),
    contacts: RECEIPT.contacts,
    trail: LINE_COPY.trail
});
