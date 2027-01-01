// check-words.mjs - a check's own sentence said as a person would, for the control center and the decisions log.
// No imports, so the rule checks and the decisions can both use it.
export const said = (t) => String(t ?? '').replace(/^--/, '').replace(/[`"]/g, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_./]+/g, ' ').trim().toLowerCase();
// The check's own sentence (rule-checks.mjs), said as a person would: "toast never takes status="negative"" → "a toast
// is never given the negative status". A shape it does not know is said with its code names as words.
// A or an, as it is said before a word.
export const a = (w) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;
export const plainCheck = (text) => {
  const t = String(text ?? '').trim().replace(/[.]$/, '');
  let m;
  if ((m = /^(--[\w-]+) is never written on (\S+?)(?:; use (--[\w-]+))?$/.exec(t))) { const own = (x) => said(x).replace(/^advanced /, '').replace(new RegExp(`^${said(m[2])} `), ''); return `the ${own(m[1])} value is never set by hand on ${a(said(m[2]))}${m[3] ? `, which uses ${own(m[3])} instead` : ''}`; }
  if ((m = /^(\S+) never takes (\w+)="([^"]*)" with (\w+)="([^"]*)"$/.exec(t))) return `${a(said(m[1]))} is never given the ${said(m[3])} ${said(m[2])} while its ${said(m[4])} is ${said(m[5])}`;
  if ((m = /^(\S+) never takes (\w+)="([^"]*)"$/.exec(t))) return `${a(said(m[1]))} is never given the ${said(m[3])} ${said(m[2])}`;
  if ((m = /^(\S+) never contains (\S+)$/.exec(t))) return m[1] === m[2] ? `${a(said(m[1]))} is never put inside another` : `${a(said(m[2]))} is never put inside ${a(said(m[1]))}`;
  if ((m = /^(\S+) always has `?(\w+)`?$/.exec(t))) return `${a(said(m[1]))} always has its ${said(m[2])} set`;
  if ((m = /^Never import from (\S+?); import from (\S+)$/.exec(t))) return `code takes ${said(m[2])} and never ${said(m[1])} directly`;
  if ((m = /^At most (\d+) (\S+) on one screen$/.exec(t))) return `there is never more than ${m[1]} ${said(m[2])} on one screen`;
  // How two components sit together (side-by-side.mjs).
  const part = (x) => { const w = /^(\S+)(?: with (.+))?$/.exec(x); return `${said(w[1])}${w[2] ? ` with ${w[2].split(' and ').map((p) => { const [k, v] = p.split('='); return v === '"true"' ? said(k) : `the ${said(v)} ${said(k)}`; }).join(' and ')}` : ''}`; };
  const SIDE = '(\\S+(?: with \\S+="[^"]*"(?: and \\S+="[^"]*")*)?)', IN = '(?: inside (\\S+))?', at = (x) => (x ? ` in ${a(said(x))}` : '');
  const form = (re) => (m = new RegExp(`^${re}$`).exec(t));
  if (form(`${SIDE} comes (last|first) (?:in its row|inside (\\S+))`)) return `${a(part(m[1]))} comes ${m[2]}${m[3] ? at(m[3]) : ' in its row'}`;
  if (form(`${SIDE} comes before ${SIDE}${IN}`)) return `${a(part(m[1]))} comes before ${a(part(m[2]))}${at(m[3])}`;
  if (form(`(\\S+) always goes between ${SIDE} and ${SIDE}${IN}`)) return `${a(said(m[1]))} always goes between ${a(part(m[2]))} and ${a(part(m[3]))}${at(m[4])}`;
  if (form(`${SIDE} is never followed by ${SIDE}${IN} without (\\S+) between them`)) return `${a(part(m[1]))} is never followed by ${a(part(m[2]))}${at(m[3])} without ${a(said(m[4]))} between them`;
  if (form(`${SIDE} (is never followed by|never sits beside) ${SIDE}${IN}`)) return `${a(part(m[1]))} ${m[2]} ${m[1] === m[3] ? 'another' : a(part(m[3]))}${at(m[4])}`;
  return t.replace(/--[\w-]+|`[^`]+`|\b[a-z]+[A-Z]\w*\b/g, (x) => said(x));
};
