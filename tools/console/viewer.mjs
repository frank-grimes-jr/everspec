import './launcher-runtime.mjs';
import path from 'node:path';
import { attachConsole } from '../../skills/everspec/assets/serve.mjs';
import { InputError } from './github.mjs';
import { projectService } from './service.mjs';
import { viewerSources } from './live.mjs';
import { buildId } from '../../skills/everspec/scripts/lib/version.mjs';
import { renderer } from '../../skills/everspec/scripts/lib/render.mjs';

const project = projectService(path.resolve('..'), process.argv.includes('--demo'));
const sources = viewerSources();
let replacing = false, requests = 0;

async function handle(req, res, graph) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const send = (status, data) => res.writeHead(status).end(JSON.stringify(data));
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return send(405, {});
  if (replacing) return send(409,{error:'Refreshing this viewer. Try again shortly.'});
  requests++;
  try {
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 1024 * 1024) return send(413, { error: 'Test plan too large.' });
    }
    let body;
    try { body = JSON.parse(raw); } catch { return send(400, {}); }
    if (body?.action==='updates' || body?.action==='refreshViewer') {
      const { busy } = project;
      const apply = body.action==='refreshViewer';
      if (apply && (busy || requests>1)) return send(409,{error:busy ?
        'Wait for validation to finish before refreshing.' : 'Another request is finishing. Try again in a moment.'});
      let next;
      try { next = sources.check(apply,viewer.refresh); }
      catch { return send(503,{error:'The update could not be loaded. The current viewer is still available. Retry after the files are ready.'}); }
      if (!apply) return send(200,{version:next.version,restart:next.restart,busy,
        css:!next.restart && body.style!==next.version.style ? next.css : undefined});
      if (next.restart) {
        if (body.service!==next.version.service) return send(409,{error:'The viewer changed again. Review the update and retry.'});
        // A client must open a fresh socket on the next request. A pooled
        // connection to the retiring process cannot follow the port handoff.
        res.setHeader('Connection','close');
        replacing = true;
        if (!await viewer.restart()) {
          replacing = false;
          return send(503,{error:'Could not restart this project viewer. The previous version is still running.'});
        }
        // The replacement owns the same URL. Flush this request before dropping
        // the old event streams, which reconnect with the existing session.
        res.once('close',()=>setImmediate(()=>process.exit(0)));
        setTimeout(()=>process.exit(0),1500).unref();
      }
      return send(200,{refreshed:true});
    }
    const control = new AbortController();
    res.on('close', () => control.abort());
    const result = await project.dispatch(body, graph, {control, onEvent(event) {
      if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.write(JSON.stringify(event) + '\n');
    }});
    if (res.headersSent) return res.end(result.complete ? '{"complete":true}\n' : '');
    return send(200, result);
  } catch (error) {
    if (res.headersSent) return res.end();
    if (error instanceof InputError) return send(400, { error: error.message });
    send(500, { error: 'Could not open project settings or start the runner. Check .everspec/console.json and retry.' });
  } finally { requests--; }
}

const viewer = attachConsole({
  get script() { return sources.script; },
  get status() { return {build:buildId(sources.version), busy:project.busy}; },
  page:renderer().page, handle
});
