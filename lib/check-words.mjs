// check-words.mjs - a check's own sentence said as a person would, for the control center and the decisions log.
// No imports, so the rule checks and the decisions can both use it.
const trim = (s, n = 300) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t; };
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
  return t.replace(/--[\w-]+|`[^`]+`|\b[a-z]+[A-Z]\w*\b/g, (x) => said(x));
};
