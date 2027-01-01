// Local adapter protocol. Read one JSON message on stdin, write one receipt on stdout.
import {adapter} from './console/adapter.mjs';
import {InputError} from './console/github.mjs';
import path from 'node:path';

try {
  if (!process.argv[2]) throw new InputError('Specify the launcher project directory.');
  const root = path.resolve(process.argv[2]);
  let raw = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    raw += chunk;
    if (raw.length > 16384) throw new InputError('Message too large.');
  }
  const message = JSON.parse(raw);
  console.log(JSON.stringify(adapter(root,message)));
} catch (err) {
  console.error(err instanceof InputError ? err.message : 'Check the project folder and JSON input.');
  process.exitCode = 1;
}
