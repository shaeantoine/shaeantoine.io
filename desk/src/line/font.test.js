import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { STORIES } from './stories.js';
import { LINE_COPY } from './copy.js';
import { OS, PHONE_NOTE_TEXT } from '../modules/bench/copy.js';

/**
 * The phone site is set in one face, Shae Hand, which has only the characters
 * Shae's handwriting was traced for (91 of them). A character it lacks would
 * fall back to another font mid-sentence. This reads the font file itself —
 * the WOFF the site serves — and checks every character the phone shows.
 */
function fontCodePoints(file) {
    const data = readFileSync(file);
    if (data.toString('ascii', 0, 4) !== 'wOFF') throw new Error('not a WOFF file');
    const tables = data.readUInt16BE(12);
    let cmap = null;
    for (let i = 0; i < tables; i += 1) {
        const at = 44 + i * 20;
        if (data.toString('ascii', at, at + 4) !== 'cmap') continue;
        const offset = data.readUInt32BE(at + 4);
        const compressed = data.readUInt32BE(at + 8);
        const length = data.readUInt32BE(at + 12);
        const raw = data.subarray(offset, offset + compressed);
        cmap = compressed < length ? inflateSync(raw) : raw;
    }
    if (!cmap) throw new Error('no cmap table');
    const points = new Set();
    const subtables = cmap.readUInt16BE(2);
    for (let i = 0; i < subtables; i += 1) {
        const at = cmap.readUInt32BE(4 + i * 8 + 4);
        const format = cmap.readUInt16BE(at);
        if (format === 4) {
            const segments = cmap.readUInt16BE(at + 6) / 2;
            for (let k = 0; k < segments; k += 1) {
                const end = cmap.readUInt16BE(at + 14 + k * 2);
                const start = cmap.readUInt16BE(at + 16 + segments * 2 + k * 2);
                if (start !== 0xffff) for (let c = start; c <= end; c += 1) points.add(c);
            }
        } else if (format === 12) {
            const groups = cmap.readUInt32BE(at + 12);
            for (let k = 0; k < groups; k += 1) {
                const start = cmap.readUInt32BE(at + 16 + k * 12);
                const end = cmap.readUInt32BE(at + 20 + k * 12);
                for (let c = start; c <= end; c += 1) points.add(c);
            }
        }
    }
    return points;
}

/** Every string the phone puts on screen in Shae Hand (alt text is read aloud, never drawn, so it's left out). */
function shown() {
    const out = [];
    const walk = (value, key) => {
        if (['alt', 'media', 'type', 'name', 'spokenCover'].includes(key)) return;
        if (typeof value === 'string') out.push(value);
        else if (typeof value === 'function') out.push(String(value(30)), String(value('9am')), String(value(true)));
        else if (Array.isArray(value)) value.forEach((v) => walk(v));
        else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => walk(v, k));
    };
    walk(STORIES.map((story) => ({ label: story.label, title: story.kind === 'hello' ? story.title : null, blocks: story.blocks.filter((b) => b.type !== 'prose' || story.kind !== 'hello') })));
    walk(LINE_COPY);
    walk(OS);
    walk(PHONE_NOTE_TEXT);
    walk(['email', 'linkedin', 'github', 'go back →', '00', '24', '0123456789:', 'Mon Tue Wed Thu Fri Sat Sun', 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec']);
    return out;
}

describe('Shae Hand', () => {
    const points = fontCodePoints(fileURLToPath(new URL('../../assets/fonts/shae-hand.woff', import.meta.url)));

    it('is the font the site serves, with Shae\'s handwriting in it', () => {
        expect(points.size, 'code points').toBeGreaterThan(60);
        for (const ch of 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,') expect(points.has(ch.codePointAt(0)), ch).toBe(true);
    });

    it('has every character the phone shows (no fallback font mid-sentence)', () => {
        const missing = new Map();
        for (const text of shown()) {
            for (const ch of text) {
                if (ch === ' ' || points.has(ch.codePointAt(0))) continue;
                if (!missing.has(ch)) missing.set(ch, text.slice(0, 60));
            }
        }
        expect([...missing].map(([ch, where]) => `"${ch}" in "${where}"`)).toEqual([]);
    });
});
