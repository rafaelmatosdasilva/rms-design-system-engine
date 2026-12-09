// install-count.mjs - how many people installed the engine, counted apart from the engine's own machines.
//
// The only number GitHub keeps about this repository is its clones, and almost all of them are the engine's own: CI
// on every pull request, the test machines, and every install's daily self-update, which is a `git pull`. In the
// first fourteen days kept, 1,254 cloning machines against 81 visitors. So clones count machines, mostly the
// project's own, and never people, and the owner cannot say how many people installed the engine at all.
//
// What GitHub counts separately is a release asset's downloads. So each release carries one small file, and the
// installer fetches it once while it installs. Nothing else ever fetches it: the self-update stays a `git pull`, and
// a run never touches it. One download is one install.
//
// ── What this does and does not say about a person ───────────────────────────────
//
// The fetch carries nothing of the person or their project: no name, no id, no project, no words, no header of our
// own. It is an anonymous HTTP GET of a public file, exactly as the clone a line above it is, and the only thing it
// leaves behind is GitHub's own counter going up by one. GitHub, not the engine, sees the request, as it already
// sees the clone. Nothing is sent to the engine's author, and there is nothing to send: a count has no sender.
//
// It is still a fetch the install would not otherwise make, so it is said plainly rather than hidden: the installer
// prints a line about it, the security page carries it, and one environment variable turns it off
// (DESIGN_SYSTEM_ENGINE_NO_COUNT=1). An install that turns it off is a working install in every other way.
//
//   MARKER                      the file each release carries
//   markerText(tag)             what is in it: the tag, and why it exists, for whoever opens it
//   countUrl(repo, tag)         where the installer fetches it from ('latest' when no tag is given)
//   wanted(env)                 whether this install counts itself
//   countLine()                 the one line the installer prints
//
// Nothing here fetches: the installers do that in their own shell, so an install needs no Node before the clone.

// Small, and readable by whoever wonders what their install downloaded.
export const MARKER = 'installed.txt';

export function markerText(tag = '') {
  return [
    `rms-design-system-engine ${tag}`.trim(),
    '',
    'This file exists to be counted. The installer fetches it once, and GitHub counts the download, which is how',
    'the project knows how many people installed the engine: its clone count is almost all its own CI and the daily',
    'self-update, so it counts machines rather than people.',
    '',
    'The fetch carries nothing about you or your project, and nothing is sent to anyone. Turn it off with',
    'DESIGN_SYSTEM_ENGINE_NO_COUNT=1 and the install works the same.',
    '',
  ].join('\n');
}

// The release the installer asks for: the newest one, unless it is installing a tag of its own.
export function countUrl(repo = 'rafaelmatosdasilva/rms-design-system-engine', tag = null) {
  const where = tag ? `download/${tag}` : 'latest/download';
  return `https://github.com/${repo}/releases/${where}/${MARKER}`;
}

// An install counts itself unless it is told not to, and never on CI: a build machine is the very thing this is
// meant to tell apart from a person.
export function wanted(env = process.env) {
  if (env.DESIGN_SYSTEM_ENGINE_NO_COUNT === '1') return false;
  if (env.CI && env.CI !== 'false' && env.CI !== '0') return false;
  return true;
}

export const countLine = () => 'ℹ  Counted this install: one anonymous download of a small file from the latest release, nothing about you. Turn it off with DESIGN_SYSTEM_ENGINE_NO_COUNT=1.';

if (import.meta.url === `file://${process.argv[1]}`) {
  // Written into the release by the release workflow.
  process.stdout.write(markerText(process.argv[2] ?? ''));
}
