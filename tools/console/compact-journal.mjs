// Offline local maintenance. No command is exposed to the viewer or adapter.
import './launcher-runtime.mjs';
import path from 'node:path';
import { compactJournal } from './fleet.mjs';
import { protectRuntime } from './privacy.mjs';

const [project,flag,...extra]=process.argv.slice(2);
if (!project || project.startsWith('-') || (flag && flag!=='--apply') || extra.length) {
  console.error('Usage: node tools/console/compact-journal.mjs PROJECT [--apply]');
  process.exitCode=1;
} else {
  try {
    const root=path.resolve(project);
    protectRuntime(root);
    const result=compactJournal(path.join(root,'.everspec'),flag==='--apply');
    console.log(JSON.stringify({...result,applied:!!result.backup}));
  } catch (error) {
    console.error('Could not compact history. Stop writers and check the project journal, permissions and free space.',error.message);
    process.exitCode=1;
  }
}
