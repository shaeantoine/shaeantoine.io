import { describe, it, expect } from 'vitest';
import { chooseSite, detectSite, PHONE_MAX_SHORT_SIDE } from './site.js';

describe('chooseSite', () => {
    it('sends touch-first small screens to the line', () => {
        expect(chooseSite({ param: null, coarse: true, shortSide: 390 }), 'iPhone portrait').toBe('line');
        expect(chooseSite({ param: null, coarse: true, shortSide: PHONE_MAX_SHORT_SIDE }), 'the boundary is a phone').toBe('line');
    });

    it('keeps tablets, touch laptops and every mouse on the desk', () => {
        expect(chooseSite({ param: null, coarse: true, shortSide: 744 }), 'iPad mini').toBe('desk');
        expect(chooseSite({ param: null, coarse: false, shortSide: 390 }), 'narrow desktop window').toBe('desk');
        expect(chooseSite({ param: null, coarse: true, shortSide: 0 }), 'unknown size').toBe('desk');
    });

    it('lets ?site= force either, and ignores anything else', () => {
        expect(chooseSite({ param: 'line', coarse: false, shortSide: 1440 })).toBe('line');
        expect(chooseSite({ param: 'desk', coarse: true, shortSide: 390 })).toBe('desk');
        expect(chooseSite({ param: 'phone', coarse: false, shortSide: 1440 }), 'unknown value falls through').toBe('desk');
    });
});

describe('detectSite', () => {
    const fakeWindow = ({ search = '', coarse = false, screen = { width: 390, height: 844 }, inner = [390, 844] } = {}) => ({
        location: { search },
        matchMedia: (query) => ({ matches: query === '(pointer: coarse)' && coarse }),
        screen,
        innerWidth: inner[0],
        innerHeight: inner[1]
    });

    it('reads the pointer and the shorter screen side', () => {
        expect(detectSite(fakeWindow({ coarse: true })), 'a phone').toBe('line');
        expect(detectSite(fakeWindow({ coarse: true, screen: { width: 1024, height: 1366 } })), 'an iPad Pro').toBe('desk');
        // Android reports the rotated screen in landscape; the shorter side is still the phone's width.
        expect(detectSite(fakeWindow({ coarse: true, screen: { width: 915, height: 412 } })), 'a phone held sideways').toBe('line');
    });

    it('honours ?site= and survives a missing screen', () => {
        expect(detectSite(fakeWindow({ search: '?site=line' })), 'forced line').toBe('line');
        expect(detectSite(fakeWindow({ search: '?still=1&site=desk', coarse: true })), 'forced desk among other flags').toBe('desk');
        expect(detectSite(fakeWindow({ coarse: true, screen: null })), 'falls back to the window size').toBe('line');
    });
});
