import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/**
 * A real production build of the page, checked where it went wrong once:
 * minified, `site === 'line' ? import(line) : import(desk)` folded into ONE
 * preload call with the desk's dependency list, so phones preloaded the whole
 * room and the line's stylesheet was never requested (dev mode injects CSS from
 * JS, so it only showed in a build). Each site's import() must carry its own
 * dependency list: the line's with its CSS and without the desk.
 *
 * It reads Vite's preload output (__vite__mapDeps), which is Vite's internal
 * format: if a Vite upgrade changes it, this fails loudly — re-check by hand
 * that the phone site's CSS loads, then update the patterns.
 */
const DESK = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('the production build', () => {
    it('gives each site its own preload list: the line with its CSS, and never the room', async () => {
        const outDir = mkdtempSync(join(tmpdir(), 'desk-build-'));
        try {
            const output = await build({
                root: DESK,
                configFile: join(DESK, 'vite.config.js'),
                logLevel: 'silent',
                build: { outDir, emptyOutDir: true, copyPublicDir: false }
            });
            const chunks = (Array.isArray(output) ? output : [output]).flatMap((o) => o.output ?? []);
            // By the modules they contain: the desk's main.js shares its chunk with three.js and the room,
            // so it isn't that chunk's facade (its import() picks main.js's namespace off it with .then()).
            const containing = (suffix) => chunks.find((c) => c.type === 'chunk' && Object.keys(c.modules ?? {}).some((id) => id.endsWith(suffix)));
            const entry = chunks.find((c) => c.type === 'chunk' && c.isEntry);
            const lineChunk = containing('/src/line/main.js');
            const deskChunk = containing('/src/main.js');
            expect(entry && lineChunk && deskChunk, 'entry, line and desk chunks exist').toBeTruthy();
            const code = readFileSync(join(outDir, entry.fileName), 'utf8');

            const table = code.match(/m\.f=\[([^\]]*)\]/);
            expect(table, 'the preload table (Vite format changed?)').toBeTruthy();
            const files = table[1].split(',').map((s) => s.replace(/["']/g, '').trim());

            const depsFor = (chunk) => {
                const name = chunk.fileName.split('/').pop().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const call = code.match(new RegExp(`\\(\\)=>import\\("\\./${name}"\\)(?:\\.then\\([^)]*\\))?,__vite__mapDeps\\(\\[([\\d,]*)\\]\\)`));
                expect(call, `${chunk.fileName}'s import() has its own preload list`).toBeTruthy();
                return call[1].split(',').filter(Boolean).map((i) => files[Number(i)]);
            };
            const line = depsFor(lineChunk);
            const desk = depsFor(deskChunk);
            expect(line.some((f) => f.endsWith('.css')), `the line preloads its stylesheet (${line.join(', ')})`).toBe(true);
            expect(line.some((f) => f.endsWith(deskChunk.fileName)), 'the line never preloads the room').toBe(false);
            expect(desk.some((f) => f.endsWith(lineChunk.fileName)), 'the room never preloads the line').toBe(false);
            expect(readdirSync(join(outDir, 'assets')).some((f) => f.endsWith('.css')), 'CSS was emitted').toBe(true);
        } finally {
            rmSync(outDir, { recursive: true, force: true });
        }
    }, 60000);
});
