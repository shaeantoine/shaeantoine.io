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
 * WHAT'S HERE. The working life from 2022 to 2024 (Amazon, in the suit; the
 * Apple internship, the first day and the project side by side; the hackathon;
 * Deloitte, two photos side by side; Stanford; ITE; NextGen, a group photo then
 * the two memos), the research (the research group's photo; the papers
 * themselves were cut 2026-12-02), the hardware Shae built (the real
 * EEG board and phone, each with a sketch to play with), then the day job: Apple
 * (the offsite photo), and Shae's open-source work on MLX (Shae at work).
 * Photos supplied by Shae 2026-12-02: amazon, apple_first_day, apple_offsite,
 * nextgen, research_group, mlx_working. (The Apple card's padlock was cut the
 * same day.)
 *
 * SHAPES. A story is { id, title, label, blocks }. `label` is its name on the
 * thread under the final portrait. Blocks are what cards.js draws:
 *   photo {media, alt}          a print, taped down
 *   gallery {label, panels}     a sideways-scrolling row of images: {media, alt}
 *   prose {text}                the paragraph
 *   meta {text}                 the quiet line: role · dates
 *   scope {readout}             the EEG trace, driven by a finger
 *   phone {…}                   the phone, sketched, to unlock and open
 */

import { PRINTS, ITE, MEMOS } from '../modules/box/copy.js';
import { READOUT, OS, PHONE_NOTE_TEXT } from '../modules/bench/copy.js';
import { WELCOME } from '../modules/monitor/copy.js';
import { COPY as RECEIPT } from '../modules/printer/copy.js';
import { LINE_COPY } from './copy.js';
import { hashFor } from './routes.js';

const WORDS = LINE_COPY.stories;

/** A card's paragraph and quiet line, from copy.js. */
const words = (id) => [
    { type: 'prose', text: WORDS[id].prose },
    ...(WORDS[id].meta ? [{ type: 'meta', text: WORDS[id].meta }] : [])
];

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
        blocks: [{ type: 'photo', media: 'amazon', alt: WORDS.amazon.alt }, ...words('amazon')]
    },
    {
        id: 'apple-intern',
        title: 'Apple, the internship',
        label: 'Apple intern',
        blocks: [
            {
                type: 'gallery',
                label: 'The internship, in photos',
                panels: [
                    { media: 'apple_first_day', alt: WORDS['apple-intern'].alt },
                    { media: 'apple_intern_project', alt: `Photo: ${PRINTS['apple-intern'].date}` }
                ]
            },
            ...words('apple-intern')
        ]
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
                    { media: 'deloitte_event', alt: WORDS.deloitte.alt },
                    { media: 'deloitte_office', alt: `Photo: ${PRINTS.deloitte.date}` }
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
                label: 'NextGen, and the two memos',
                panels: [
                    { media: 'nextgen', alt: WORDS.memos.alt },
                    { media: 'memo_puralink', alt: MEMOS.puralink.typed },
                    { media: 'memo_fluency', alt: MEMOS.fluency.typed }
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
            { type: 'photo', media: 'research_group', alt: WORDS.research.alt },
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
        blocks: [{ type: 'photo', media: 'apple_offsite', alt: WORDS.apple.alt }, ...words('apple')]
    },
    {
        id: 'mlx',
        title: 'MLX',
        label: 'MLX',
        blocks: [{ type: 'photo', media: 'mlx_working', alt: WORDS.mlx.alt }, ...words('mlx')]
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
