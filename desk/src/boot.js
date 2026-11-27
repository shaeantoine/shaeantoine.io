/**
 * The page's entry: picks the site (src/site.js) and loads only that one.
 *
 *   desk  src/main.js       — the 3D room: three.js, the models, the modules
 *   line  src/line/main.js  — the phone site: the stories and one canvas
 *
 * Each is its own chunk, behind a dynamic import, so a phone never downloads the
 * room and a desktop never downloads the line. index.html's markup is the
 * desk's; the line takes what it needs (the veil, the fallback) and removes
 * the rest.
 */
import { detectSite } from './site.js';

const site = detectSite();
document.documentElement.dataset.site = site;

// One import() per site, each in its own function — NOT `cond ? import(a) : import(b)`.
// Minified, the ternary folds into a single preload call carrying only the desk's
// dependency list: phones then preloaded the 900 kB room and never got the line's
// CSS. boot.build.test.js checks the built entry for exactly this.
const SITES = {
    line: () => import('./line/main.js'),
    desk: () => import('./main.js')
};
const load = SITES[site]();

load.catch((error) => {
    // A chunk that never arrived (a dropped connection, a deploy mid-visit):
    // say so rather than leave the loading veil up forever.
    console.error(`[site] The ${site} site failed to load.`, error);
    const fallback = document.getElementById('webgl-fallback');
    if (fallback) {
        (fallback.querySelector('p') ?? fallback).textContent = 'Something went wrong loading the page. Reload to try again.';
        fallback.hidden = false;
    }
    const veil = document.getElementById('loading-veil');
    if (veil) veil.hidden = true;
});
