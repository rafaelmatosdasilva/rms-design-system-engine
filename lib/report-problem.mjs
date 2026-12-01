// report-problem.mjs - where a person reports a problem the engine could not get past, said at the moment it happens.
//
// A run that stops on something the engine did not expect used to end with the error alone. Most people who hit one
// never look for the issue tracker, so the engine never heard of it. This is the line that follows such an error: the
// form to use, what to put in it, and what to keep out of it, since the tracker is public.
//
// Nothing is sent. The person opens the form and writes what they choose, so the engine's promise that it sends
// nothing about anyone stays whole.

export const REPORT_URL = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/issues/new?template=bug_report.yml';

// The lines said after an error the engine did not expect. → string[]
export function reportProblemLines() {
  return [
    'If this looks like the engine\'s fault, please tell its author. Nothing is sent for you: open the form and write',
    `what you choose. ${REPORT_URL}`,
    'Put in the line above and what `rms-design-system-engine --version` says. Leave out your project\'s names, paths',
    'and code: the tracker is public.',
  ];
}
