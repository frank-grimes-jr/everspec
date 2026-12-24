// Runs inside the disposable Node test process. Never forward names, console output,
// assertion payloads or stacks. Only summarize completed test events.
import { writeSync } from 'node:fs';

export default async function* summarize(events) {
  const counts = { passed: 0, failed: 0, skipped: 0, todo: 0 };
  let firstFailure = null;
  for await (const { type, data } of events) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    // Node may emit a passing file wrapper even when the file registers zero tests.
    if (data.details?.type === 'suite' || data.name === 'check.mjs' || data.name === data.file ||
        /[/\\]check\.mjs$/.test(data.name)) continue;
    if (data.todo) counts.todo++;
    else if (data.skip) counts.skipped++;
    else if (type === 'test:pass') counts.passed++;
    else {
      counts.failed++;
      if (!firstFailure) firstFailure = {
        line: Number.isSafeInteger(data.line) ? data.line : null,
        assertion: data.details?.error?.cause?.code === 'ERR_ASSERTION',
      };
    }
  }
  // A dedicated channel keeps ordinary process output out of the result parser.
  writeSync(3, JSON.stringify({ counts, firstFailure }));
}
