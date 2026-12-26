// Follow your team's activity (decision-records.mjs chainFindings): the chain of which record overruled which, each break
// planted in a folder of records and the same folder with it mended. Read from the records alone, with no git.
import { parseRecord, chainFindings } from '../../lib/decision-records.mjs';

const RECORD = (id, status, links = '') => parseRecord(`# Record ${id}\n\nStatus: ${status}\n\n## Context\n\nWhy.\n\n## Decision\n\nWhat.\n${links}`, `docs/decisions/${id}.md`);
const kinds = (records) => chainFindings(records).map((f) => f.kind);
// The mended chain: 0001 superseded by 0002, which is in force, both linking each other.
const mended = () => [RECORD('0001-radius', 'Superseded', '\nSuperseded by [0002](0002-radius.md)\n'), RECORD('0002-radius', 'Accepted', '\nSupersedes [0001](0001-radius.md)\n')];

export const proofs = {
  'decision-records.mjs:unknown-record': {
    planted: () => kinds([RECORD('0001-radius', 'Superseded', '\nSuperseded by [0009](0009-radius.md)\n')]),
    clean: () => kinds([...mended(), RECORD('0003-tone', 'Accepted', '\nSupersedes [an older page](https://example.com/adr/12)\n')]),
  },
  'decision-records.mjs:chain-loop': {
    planted: () => kinds([RECORD('0001-radius', 'Superseded', '\nSuperseded by [0002](0002-radius.md)\n'), RECORD('0002-radius', 'Superseded', '\nSuperseded by [0001](0001-radius.md)\n')]),
    clean: () => kinds(mended()),
  },
  'decision-records.mjs:still-accepted': {
    planted: () => kinds([RECORD('0001-radius', 'Accepted'), RECORD('0002-radius', 'Accepted', '\nSupersedes [0001](0001-radius.md)\n')]),
    clean: () => kinds(mended()),
  },
  'decision-records.mjs:no-successor': {
    planted: () => kinds([RECORD('0001-radius', 'Superseded')]),
    clean: () => kinds(mended()),
  },
  'decision-records.mjs:unknown-status': {
    planted: () => kinds([RECORD('0001-radius', 'Approved')]),
    clean: () => kinds([RECORD('0001-radius', 'Accepted')]),
  },
};
