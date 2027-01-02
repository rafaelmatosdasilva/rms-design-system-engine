// entities.mjs - the characters HTML writes by name or by number, read back (&nbsp; a space, &amp; an ampersand, &#8217;
// and &#x2019; by number).
//
//   decodeEntities(text) → the text with each one it knows as the character it is, any other left as written
const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·', bull: '•', times: '×', copy: '©', reg: '®', trade: '™', larr: '←', rarr: '→' };
export const decodeEntities = (t) => String(t ?? '').replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()] ?? m);
