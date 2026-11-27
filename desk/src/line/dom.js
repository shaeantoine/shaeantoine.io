/**
 * Small DOM helpers the phone site's modules share: elements, the drawn arrow,
 * and a hand-drawn outline (the phone's body, the scope's screen) in the line's
 * ink. Kept apart so cards.js, phone.js and main.js don't import each other.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** el('p', { class: 'x' }, 'text', child…). Custom properties in `style` go through setProperty. */
export function el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'style' && typeof value === 'object') {
            for (const [name, v] of Object.entries(value)) {
                if (name.startsWith('--')) node.style.setProperty(name, v);
                else node.style[name] = v;
            }
        } else if (key === 'dataset') {
            Object.assign(node.dataset, value);
        } else {
            node.setAttribute(key, value === true ? '' : String(value));
        }
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
}

/** An SVG element with attributes. */
export function svg(tag, attributes = {}, ...children) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attributes)) if (value !== null && value !== undefined) node.setAttribute(key, String(value));
    node.append(...children.flat().filter(Boolean));
    return node;
}

/** A hand-drawn arrow (a slightly wavering stroke and a two-line head). */
export function arrow({ direction = 'right', width = 30, height = 14 } = {}) {
    const down = direction === 'down';
    return svg('svg', {
        viewBox: down ? '0 0 14 30' : '0 0 30 14',
        width: down ? height : width,
        height: down ? width : height,
        'aria-hidden': 'true',
        class: 'line-arrow'
    }, svg('path', {
        d: down ? 'M7 1.5 C6.2 8 7.8 15 6.8 27 M2.2 21.5 L6.8 27.4 L11.6 21.8' : 'M1.5 7.4 C8 6.4 15 8.2 27 6.8 M21.4 2.4 L27.4 6.8 L21.8 11.6',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
    }));
}

/**
 * The path data of a rounded rectangle drawn by hand: its outline sampled every
 * few px, each point nudged by up to `jitter` px, joined through midpoints so it
 * wavers rather than zigzags. Deterministic for a given `random` (core/rng.js).
 */
export function inkRect(width, height, radius, random, { jitter = 0.7, step = 9, inset = 1.5 } = {}) {
    const w = width - 2 * inset;
    const h = height - 2 * inset;
    const r = Math.min(radius, w / 2, h / 2);
    const straight = 2 * (w - 2 * r) + 2 * (h - 2 * r);
    const perimeter = straight + 2 * Math.PI * r;
    const count = Math.max(24, Math.round(perimeter / step));
    const at = (d) => {
        // Walk the outline clockwise from the top-left corner's end.
        const sides = [w - 2 * r, (Math.PI * r) / 2, h - 2 * r, (Math.PI * r) / 2, w - 2 * r, (Math.PI * r) / 2, h - 2 * r, (Math.PI * r) / 2];
        let k = 0;
        let left = d % perimeter;
        while (left > sides[k]) { left -= sides[k]; k = (k + 1) % 8; }
        const arc = (cx, cy, from) => {
            const a = from + left / r;
            return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        };
        switch (k) {
            case 0: return [r + left, 0];
            case 1: return arc(w - r, r, -Math.PI / 2);
            case 2: return [w, r + left];
            case 3: return arc(w - r, h - r, 0);
            case 4: return [w - r - left, h];
            case 5: return arc(r, h - r, Math.PI / 2);
            case 6: return [0, h - r - left];
            default: return arc(r, r, Math.PI);
        }
    };
    const points = Array.from({ length: count }, (_, i) => {
        const [x, y] = at((i / count) * perimeter);
        return [inset + x + (random() * 2 - 1) * jitter, inset + y + (random() * 2 - 1) * jitter];
    });
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let d = `M${mid(points[count - 1], points[0]).map((v) => v.toFixed(1)).join(' ')}`;
    for (let i = 0; i < count; i += 1) {
        const p = points[i];
        const m = mid(p, points[(i + 1) % count]);
        d += `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
    }
    return `${d}Z`;
}
