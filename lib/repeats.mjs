// repeats.mjs - what keeps coming back, ranked, and whether the guard put on it holds.
//
// A lesson says a fault came back. Nothing said which faults come back most, whether that is worse than last month,
// or whether the guard a person agreed to actually stopped anything. A guard that never stopped its fault looks
// exactly like one that did: both read as "held", because both were written.
//
// Two readings, from what the engine already keeps (lessons.mjs: the lessons file and the seen file):
//
//   returning(view, { now, days })  the faults seen more than once in the window, most first, each with how many
//                                   times, when it was last seen, and how that compares with the window before it
//                                   (up, down, same, new, gone).
//   guardProof(view, { now })       for every lesson a person turned into a guard: how often its fault was seen
//                                   before the guard was written and how often since. A guard with sightings after
//                                   it did not hold, however well written it reads.
//
// The window is counted back from `now`, and the window before it is the same length again, so "worse than last
// month" is the same question every month. A fault first seen inside the window is new, not rising: there is nothing
// to compare it with, and calling it a rise reads as a trend that never happened.
//
// Pure: both take the view lessons.mjs already builds, and nothing is read or written here.

export const DAYS = 30;

const ms = (d) => new Date(d).getTime();
const at = (x) => (x?.at ? ms(x.at) : NaN);
const day = (iso) => String(iso ?? '').slice(0, 10);

// Every time one lesson's fault was seen: the cases it was made from, and every time it came back.
// Each { at, where, how }, oldest first, the ones with no date left out (they cannot be put in a window).
export function sightings(lesson = {}) {
  return [...(lesson.evidence ?? []), ...(lesson.back ?? [])]
    .filter((c) => c && c.at && !Number.isNaN(ms(c.at)))
    .map((c) => ({ at: c.at, where: c.where ?? null, how: c.how ?? null }))
    .sort((a, b) => ms(a.at) - ms(b.at));
}

// The faults seen more than once in the window, most first.
// → [{ id, what, times, last, before, trend, places }]
//   times: in this window. before: in the window of the same length before it. trend: 'new' | 'up' | 'down' | 'same'.
export function returning(view = {}, { now = new Date().toISOString(), days = DAYS, least = 2 } = {}) {
  const end = ms(now), span = days * 86400000, start = end - span, prevStart = start - span;
  const rows = [];
  for (const l of view.lessons ?? []) {
    const seen = sightings(l);
    const inWindow = seen.filter((s) => ms(s.at) > start && ms(s.at) <= end);
    if (inWindow.length < least) continue;
    const before = seen.filter((s) => ms(s.at) > prevStart && ms(s.at) <= start).length;
    const first = seen.length ? ms(seen[0].at) : end;
    // Nothing before the window it first appeared in is a rise: it is the first time anybody has seen it.
    const trend = first > prevStart && !before ? 'new'
      : inWindow.length > before ? 'up' : inWindow.length < before ? 'down' : 'same';
    rows.push({ id: l.id, what: l.what, times: inWindow.length, last: day(inWindow[inWindow.length - 1].at),
      before, trend, places: [...new Set(inWindow.map((s) => s.where).filter(Boolean))] });
  }
  return rows.sort((a, b) => b.times - a.times || String(a.id).localeCompare(String(b.id)));
}

// For each lesson a person turned into a guard: its fault before the guard, and since.
// → [{ id, what, guard, place, at, before, after, holds, last }], the ones that did not hold first.
export function guardProof(view = {}, { now = new Date().toISOString() } = {}) {
  const rows = [];
  for (const l of view.lessons ?? []) {
    if (!l.became?.at) continue;
    const written = ms(l.became.at);
    const seen = sightings(l);
    const after = seen.filter((s) => ms(s.at) > written);
    rows.push({ id: l.id, what: l.what, guard: l.became.form, place: l.became.place ?? null, at: day(l.became.at),
      before: seen.filter((s) => ms(s.at) <= written).length, after: after.length,
      holds: !after.length, last: after.length ? day(after[after.length - 1].at) : null });
  }
  return rows.sort((a, b) => a.holds - b.holds || b.after - a.after || String(a.id).localeCompare(String(b.id)));
}

const WORD = { up: 'more than the month before', down: 'fewer than the month before', same: 'as many as the month before', new: 'first seen this month' };

// What a person is told, once: what keeps coming back, and which guards did not hold.
// → [a line, …], empty when there is nothing to say.
export function repeatLines(view = {}, { now = new Date().toISOString(), days = DAYS, most = 5 } = {}) {
  const back = returning(view, { now, days }), loose = guardProof(view, { now }).filter((g) => !g.holds);
  if (!back.length && !loose.length) return [];
  const out = [''];
  if (back.length) {
    out.push(`🔁 KEEPS COMING BACK  ${back.length} in the last ${days} days, most first:`);
    for (const r of back.slice(0, most)) out.push(`   • ${r.what} — ${r.times}×, last ${r.last} (${WORD[r.trend]}${r.trend === 'new' ? '' : `: ${r.before}`})`);
    if (back.length > most) out.push(`   • and ${back.length - most} more`);
  }
  if (loose.length) {
    out.push(`🛡️  A GUARD THAT DID NOT HOLD  ${loose.length}:`);
    for (const g of loose.slice(0, most)) out.push(`   • ${g.what} — ${g.before}× before the guard of ${g.at}, ${g.after}× since, last ${g.last}`);
    if (loose.length > most) out.push(`   • and ${loose.length - most} more`);
  }
  return out;
}
