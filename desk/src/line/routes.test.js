import { describe, it, expect } from 'vitest';
import { resolveHash, hashFor, ROUTE_IDS } from './routes.js';
import { STORIES } from './stories.js';

describe('routes', () => {
    it('gives every story a hash that leads back to it', () => {
        for (const story of STORIES) {
            expect(resolveHash(hashFor(story.id)), `${story.id} → ${hashFor(story.id) || '(no hash)'}`).toBe(story.id);
        }
        expect(resolveHash(hashFor('reveal')), 'the reveal').toBe('reveal');
    });

    it('opens the matching story for any of the desk\'s routes, even ones the phone leaves out', () => {
        const cases = {
            '#box/amazon/back': 'amazon',
            '#box': 'amazon',
            '#box/ch-2023': 'apple-intern',
            '#box/ch-2024': 'stanford',
            '#box/trophy': 'trophy',
            '#box/puralink/turned': 'memos',
            '#box/fluency/turned': 'memos',
            '#box/end': 'memos',
            '#bench': 'eeg',
            '#bench/back': 'eeg',
            '#bench/phone/open/log': 'phone',
            '#monitor/note': 'apple-intern',
            '#monitor/dot': 'apple-intern',
            '#monitor/walk': 'hello',
            '#monitor/trash': 'mlx',
            '#monitor/now': 'phone',
            '#monitor/apple': 'apple',
            '#badge/front': 'apple',
            '#paper': 'research',
            '#paper/drai/notes': 'research',
            '#printer/again': 'reveal',
            '#desk/after': 'reveal'
        };
        for (const [hash, id] of Object.entries(cases)) expect(resolveHash(hash), hash).toBe(id);
    });

    it('starts at the top for the desk itself, and refuses what it doesn\'t know', () => {
        for (const hash of ['', '#', '#desk', '#monitor', '#monitor/readme/map']) expect(resolveHash(hash), hash || '(empty)').toBe('hello');
        expect(resolveHash('#nonsense'), 'unknown').toBe(null);
        expect(resolveHash('#boxes'), 'a prefix of a word is not a route').toBe(null);
    });

    it('decodes and tolerates a leading slash', () => {
        expect(resolveHash('#/box/apple-intern'), 'hash-bang style').toBe('apple-intern');
        expect(resolveHash('#paper%2Fpvsnp'), 'encoded slash').toBe('research');
    });

    it('knows every route it hands out', () => {
        expect(new Set(ROUTE_IDS), 'route ids are the stories plus the reveal').toEqual(new Set([...STORIES.map((s) => s.id), 'reveal']));
    });
});
