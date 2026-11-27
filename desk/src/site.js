/**
 * Which site this visit gets: the desk (src/main.js, the 3D room) or the line
 * (src/line/main.js, the phone site). Decided once, by src/boot.js, before
 * either is downloaded, and never revisited — turning a phone sideways mid-visit
 * must not swap one site for the other.
 *
 * THE RULE. The line is for phones: a finger as the primary pointer AND a
 * screen whose shorter side is a phone's (≤ PHONE_MAX_SHORT_SIDE CSS px).
 * Everything else gets the desk, including tablets — an iPad has room for the
 * room, and core/flags.js already gives touch devices the desk's lighter
 * renderer tier. A narrow desktop window is still a desktop (fine pointer).
 *
 * The shorter side of `screen`, not the window: iOS reports the portrait
 * screen whatever the orientation, Android swaps it, and the shorter side is
 * the same either way. A window that is small because of split view or zoom
 * doesn't make an iPad a phone.
 *
 *   ?site=line | ?site=desk   force either (how to see the phone site on a Mac).
 *   (?tier= is separate: the desk's renderer tier, see core/flags.js.)
 */

/** The largest "shorter side" that counts as a phone, CSS px. The biggest phones are ~440; small tablets start at 744. */
export const PHONE_MAX_SHORT_SIDE = 600;

const SITES = ['line', 'desk'];

/**
 * @param {{ param: string|null, coarse: boolean, shortSide: number }} input
 * @returns {'line'|'desk'}
 */
export function chooseSite({ param, coarse, shortSide }) {
    if (SITES.includes(param)) return param;
    return coarse && shortSide > 0 && shortSide <= PHONE_MAX_SHORT_SIDE ? 'line' : 'desk';
}

/** chooseSite for the live page (or a window-shaped object, for tests). */
export function detectSite(win = window) {
    const param = new URLSearchParams(win.location?.search ?? '').get('site');
    if (param !== null && !SITES.includes(param)) {
        console.warn(`[site] Ignoring ?site=${param} — expected line or desk.`);
    }
    const coarse = Boolean(win.matchMedia?.('(pointer: coarse)').matches);
    const width = win.screen?.width || win.innerWidth || 0;
    const height = win.screen?.height || win.innerHeight || 0;
    return chooseSite({ param, coarse, shortSide: Math.min(width, height) });
}
