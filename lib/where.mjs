// where.mjs - where a task's work happens, in the one set of words every part of the engine uses.
//
// A task says the place, never a person: whoever acts there, the agent included, does it. The accessibility tasks, the
// Figma-code comparison, the terminal's report and every page of the control center say it with these words, and the
// control center's own copy of them (05-to-do.js) is held to this one (test/where.test.mjs).
//   figma  - the change is made in the Figma file
//   code   - the change is made in the code: markup, styles, and the words and pages the code holds
//   person - nothing to change yet: a person looks and says
//   both   - which side is right is still to decide, so the change is in one of the two
// A task that owes a step in Figma and one in the code is two tasks, one a place, never this one.

export const WHERE = { figma: 'In Figma', code: 'In the code', person: 'By hand', both: 'In Figma or in the code' };
export const PLACES = ['figma', 'code', 'person'];

export const whereSays = (place) => WHERE[place] ?? WHERE.both;

// The place a task's own words open on ("In Figma, rename…"), or null when they name none.
export function placeSaid(todo = '') {
  const m = /^In (Figma|the code),/.exec(String(todo).trim());
  return m ? (m[1] === 'Figma' ? 'figma' : 'code') : null;
}

// Steps that follow one another in the same place are one step there: its words, one after the other.
export function stepsByPlace(steps = []) {
  const out = [];
  for (const s of steps) {
    const had = out.find((x) => x.who === s.who);
    if (!had) { out.push({ who: s.who, todo: s.todo }); continue; }
    if (s.todo && !had.todo.includes(s.todo)) had.todo = `${had.todo.replace(/([^.!?])$/, '$1.')} ${s.todo}`;
  }
  return out.map((s, i) => ({ ...s, step: i + 1, steps: out.length }));
}
