/**
 * The phone site's images: the desk's own photos in src/media (and three added
 * for the phone: the new hackathon and Deloitte photos, and Shae's phone), with
 * their pixel sizes. Every <img> gets width/height from here up front, so the
 * page never moves as photos arrive —
 * the line's choreography is measured off the layout. stories.test.js checks
 * each size against the file.
 *
 * (core/media.js does the same job for the desk, but it builds three.js
 * textures, and this site must not load three.js.)
 */
export const MEDIA = Object.freeze({
    apple_intern_project: Object.freeze([900, 1200]),
    hackathon_champions: Object.freeze([1200, 800]),
    deloitte_office: Object.freeze([900, 1200]),
    deloitte_event: Object.freeze([1200, 900]),
    stanford: Object.freeze([1200, 675]),
    ite_forbes_cover: Object.freeze([798, 670]),
    memo_puralink: Object.freeze([927, 1200]),
    puralink_article_team: Object.freeze([798, 530]),
    memo_fluency: Object.freeze([927, 1200]),
    fluency_afr_clip: Object.freeze([1200, 494]),
    eeg: Object.freeze([900, 1200]),
    pixel_lineage: Object.freeze([900, 1600]),
    'papers/p_vs_np-cover': Object.freeze([990, 1400]),
    'papers/paging_doctor_ai-cover': Object.freeze([991, 1400])
});

/**
 * A URL for a src/media file that works in dev and in the build. The
 * template-literal `new URL` is what Vite turns into a glob over src/media
 * (the same form core/media.js uses), so the files are fingerprinted into dist.
 */
export function mediaUrl(name) {
    const file = /\.[a-z0-9]+$/i.test(name) ? name : `${name}.jpg`;
    return new URL(`../media/${file}`, import.meta.url).href;
}
