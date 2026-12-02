import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { STORIES, ENDING, storyById } from './stories.js';
import { LINE_COPY } from './copy.js';
import { MEDIA, mediaUrl } from './media.js';

const ORDER = ['hello', 'amazon', 'apple-intern', 'trophy', 'deloitte', 'stanford', 'ite', 'memos', 'research', 'eeg', 'phone', 'apple', 'mlx'];
const MONTHS = new Set(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']);
const CARDS = STORIES.slice(1);

/** Every string a story will put on screen (the shapes cards.js renders). */
function strings(value, out = []) {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
    else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) if (!['type', 'media', 'name', 'alt'].includes(k)) strings(v, out);
    }
    return out;
}

/** Every block, panels of galleries included. */
const allBlocks = (story) => story.blocks.flatMap((b) => (b.type === 'gallery' ? [b, ...b.panels] : [b]));

/** A JPEG's pixel size, from its first SOF marker. */
function jpegSize(file) {
    const bytes = readFileSync(file);
    let at = 2;
    while (at < bytes.length) {
        if (bytes[at] !== 0xff) throw new Error(`${file}: lost sync at ${at}`);
        const marker = bytes[at + 1];
        const length = bytes.readUInt16BE(at + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
        }
        at += 2 + length;
    }
    throw new Error(`${file}: no SOF marker`);
}

describe('stories', () => {
    it('are the ones Shae kept, in the line\'s order', () => {
        expect(STORIES.map((s) => s.id)).toEqual(ORDER);
        expect(new Set(STORIES.map((s) => s.label)).size, 'every name on the thread is different').toBe(STORIES.length);
    });

    it('each card is one paragraph of full sentences, and at most one quiet line', () => {
        for (const story of CARDS) {
            const prose = story.blocks.filter((b) => b.type === 'prose');
            expect(prose.length, `${story.id}: one paragraph`).toBe(1);
            expect(prose[0].text, `${story.id}: ends like a sentence`).toMatch(/[.!?]$/);
            expect(prose[0].text, `${story.id}: in Shae's voice`).toMatch(/\b(I|my|My|I’m|I’d|I’ve)\b/);
            expect(story.blocks.filter((b) => b.type === 'meta').length, `${story.id}: at most one quiet line`).toBeLessThanOrEqual(1);
            const kinds = new Set(story.blocks.map((b) => b.type));
            for (const gone of ['chapter', 'divider', 'lead', 'body', 'hand', 'clipping', 'thread', 'badge', 'sticky']) {
                expect(kinds.has(gone), `${story.id}: no ${gone}`).toBe(false);
            }
        }
    });

    it('keeps Shae\'s own Amazon paragraph word for word', () => {
        expect(storyById('amazon').blocks.find((b) => b.type === 'prose').text).toBe(
            'My first corporate job was working at Amazon. I was interning to help the retail team sell more toys. I rocked up on my first day in a full suit. I quickly realized that was not the done thing. But I ended up loving it.'
        );
        expect(storyById('amazon').blocks[0], 'with the photo: the suit').toMatchObject({ type: 'photo', media: 'amazon' });
    });

    it('never says a name twice: the quiet line leaves the company to the paragraph', () => {
        for (const story of CARDS) {
            const meta = story.blocks.find((b) => b.type === 'meta');
            if (!meta) continue;
            const prose = story.blocks.find((b) => b.type === 'prose').text.toLowerCase();
            const names = meta.text.split(/[^A-Za-z]+/).filter((w) => w.length >= 3 && /^[A-Z]/.test(w) && !MONTHS.has(w.toLowerCase()) && !['Software', 'Growth', 'Quantitative', 'Chief', 'Investment'].includes(w));
            for (const name of names) expect(prose.includes(name.toLowerCase()), `${story.id}: "${name}" twice`).toBe(false);
        }
    });

    it('never puts an empty string on screen', () => {
        for (const story of STORIES) {
            for (const text of strings(story.blocks)) expect(text.trim().length, `${story.id}: "${text}"`).toBeGreaterThan(0);
        }
    });

    it('lets pictures speak for themselves: galleries carry images, no captions', () => {
        const galleries = CARDS.filter((s) => s.blocks.some((b) => b.type === 'gallery')).map((s) => s.id);
        expect(galleries).toEqual(['apple-intern', 'deloitte', 'memos']);
        for (const story of CARDS) {
            for (const gallery of story.blocks.filter((b) => b.type === 'gallery')) {
                for (const panel of gallery.panels) {
                    expect(Object.keys(panel).sort(), `${story.id}: a panel is just its image`).toEqual(['alt', 'media']);
                }
            }
        }
        const research = storyById('research').blocks.filter((b) => b.media);
        expect(research, 'research: just the group photo, no papers').toEqual([expect.objectContaining({ type: 'photo', media: 'research_group' })]);
    });

    it('shows the hardware Shae built, not just a sketch of it', () => {
        expect(storyById('eeg').blocks[0], 'the real board first').toMatchObject({ type: 'photo', media: 'eeg' });
        expect(storyById('phone').blocks[0], 'the real phone first').toMatchObject({ type: 'photo', media: 'pixel_lineage' });
        expect(storyById('eeg').blocks.at(-1).type, 'then the trace to play with').toBe('scope');
        expect(storyById('phone').blocks.at(-1).type, 'then the sketch to play with').toBe('phone');
        for (const id of ['eeg', 'phone']) expect(storyById(id).blocks.find((b) => b.type === 'prose').text, `${id}: says it was built`).toMatch(/\bI built\b/);
    });

    it('declares every image\'s real size, so nothing moves as photos load', () => {
        const used = STORIES.flatMap(allBlocks).map((b) => b.media).filter(Boolean);
        expect(used).toContain('hackathon_champions');
        expect(used).toContain('deloitte_event');
        expect(used).not.toContain('amazon_first_day');
        for (const name of ['amazon', 'apple_first_day', 'apple_offsite', 'nextgen', 'research_group', 'mlx_working']) expect(used).toContain(name);
        const nextgen = storyById('memos').blocks.find((b) => b.type === 'gallery').panels.map((p) => p.media);
        expect(nextgen, 'NextGen: the group photo, then just the two memos').toEqual(['nextgen', 'memo_puralink', 'memo_fluency']);
        for (const name of used) {
            expect(MEDIA[name], `${name} has a declared size`).toBeTruthy();
            const file = fileURLToPath(mediaUrl(name));
            expect(existsSync(file), `${name} exists`).toBe(true);
            expect(jpegSize(file), `${name} is really ${MEDIA[name].join(' × ')}`).toEqual(MEDIA[name]);
        }
    });

    it('the phone\'s own words never tell a finger to click or press Esc', () => {
        for (const text of strings(LINE_COPY)) expect(text, `"${text}"`).not.toMatch(/\b(click|esc|desk|monitor|cursor)\b/i);
    });

    it('ends with the contact details from the receipt', () => {
        expect(ENDING.contacts.map(([label]) => label)).toEqual(['email', 'linkedin', 'github']);
        for (const [, value, href] of ENDING.contacts) {
            expect(value.length).toBeGreaterThan(0);
            expect(href).toMatch(/^(mailto:|https:\/\/)/);
        }
    });
});
