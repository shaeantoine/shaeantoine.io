/**
 * The receipt's words. Verbatim from the brief; "—" there separates label and value.
 *
 * Their own file (no imports) so the phone site (src/line/) can read the
 * contact details without loading the receipt's painter, and with it three.js.
 * receipt.js re-exports COPY, so `import { COPY } from './receipt.js'` still works.
 */
export const COPY = Object.freeze({
    store: "SHAE McKENNA'S DESK",
    title: 'VISITOR RECEIPT',
    time: 'time at the desk',
    picked: 'things picked up',
    visits: 'visits',
    // [label, value as printed, link]. The printed value is the short form a
    // receipt would carry; the link is what the "#printer" view offers as a
    // real, clickable link beside "Save receipt" (index.js contactLinks).
    contacts: Object.freeze([
        Object.freeze(['email', 'shaeantoine@gmail.com', 'mailto:shaeantoine@gmail.com']),
        Object.freeze(['linkedin', 'linkedin.com/in/shaemckenna', 'https://www.linkedin.com/in/shaemckenna/']),
        Object.freeze(['github', 'github.com/shaeantoine', 'https://github.com/shaeantoine'])
    ]),
    thanks: 'thank you for visiting'
});
