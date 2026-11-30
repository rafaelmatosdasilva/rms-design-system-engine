// old-names.mjs - the names a setup written before the control center was named so still uses, read as today's.
//
// The page was once called the control center, and a team's hooks, scripts and CI jobs may still pass its old flags. They
// keep working: each is read as the name it has now, before anything else reads the command line. Nothing says the
// old names anywhere a person reads (the help, the guide, the docs, the page), so a new team only ever meets today's.
const FLAGS = { '--styleguide': '--control-center', '--publish-styleguide': '--publish-control-center', '--styleguide-check': '--control-center-check' };

// The command line with every old flag read as today's. → the same array, changed in place
export function currentFlags(argv = process.argv) {
  for (let i = 0; i < argv.length; i++) if (Object.hasOwn(FLAGS, argv[i])) argv[i] = FLAGS[argv[i]];
  return argv;
}
currentFlags();

// The control center's settings in ds-config.json: controlCenter, or styleguide in a setup written before. → its block
export const controlCenterOf = (cfg) => cfg?.controlCenter ?? cfg?.styleguide;
// A store or an accessibility setting named for the control center, either way: stores.controlCenter, a11y.controlCenter.
export const ccKeyOf = (o) => (o ? o.controlCenter ?? o.styleguide : undefined);
