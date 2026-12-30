import { privateText } from './private-text.mjs';
import { InputError } from './github.mjs';
import { isDeepStrictEqual } from 'node:util';

function jsonTarget(check) {
  let expected;
  try { expected = JSON.parse(check.expect); } catch {}
  if (!expected || typeof expected!=='object' || Array.isArray(expected) || !Object.keys(expected).length ||
      !/^(\/([^~/]|~[01])*)*$/.test(check.pointer) || privateText(JSON.stringify(expected)))
    throw new InputError('Use a JSON pointer such as /requests and a nonempty JSON object of expected fields.');
  return expected;
}
// Assert all expected fields on one record. Collections require an exact, unique ID.
function jsonCheck(body,check) {
  let value;
  try { value=JSON.parse(body); } catch { return failed('Response was not valid JSON.'); }
  for (const token of check.pointer.split('/').slice(1)) {
    const key = token.replaceAll('~1','/').replaceAll('~0','~');
    if (!value || typeof value!=='object' || !Object.hasOwn(value,key) || Array.isArray(value) && !/^(0|[1-9]\d*)$/.test(key))
      return failed('JSON target missing.');
    value = value[key];
  }
  const expected = jsonTarget(check);
  if (Array.isArray(value)) {
    if (!['string','number'].includes(typeof expected.id) || expected.id==='' || Object.keys(expected).length<2)
      return review('For a collection, include id and at least one other expected field.');
    const matches = value.filter(row=>row?.id===expected.id);
    if (matches.length!==1) return failed('Expected exactly one matching record.');
    value = matches[0];
  }
  return value && typeof value==='object' && Object.entries(expected).every(([key,v]) =>
    Object.hasOwn(value,key) && isDeepStrictEqual(value[key],v))
    ? passed('All expected fields matched on the selected record.') : failed('A field was missing or differed in type or value.');
}

export function planFor(input, requirements) {
  if (!Array.isArray(input?.checks) || input.checks.length > 500) throw new InputError('Review your test plan.');
  let url;
  try { url = new URL(input.url); } catch {}
  if (!url || url.protocol !== 'http:' || !['localhost','127.0.0.1'].includes(url.hostname) ||
      !url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/')
    throw new InputError('Use a local test server such as http://localhost:3000. Add paths to individual checks.');
  const ids = new Set();
  const checks = input.checks.map(c => {
    const req = requirements.find(r => r.id === c?.id && r.title === c?.title);
    if (!req || ids.has(c.id)) throw new InputError('Requirements changed. Refresh and review your test plan.');
    ids.add(c.id);
    if (!['http', 'json', 'browser'].includes(c.kind)) throw new InputError('Choose a supported check.');
    const check = { id: req.id, title: req.title, kind: c.kind };
    for (const key of c.kind === 'http' ? ['path', 'expect'] : c.kind==='json' ? ['path','pointer','expect'] : ['path', 'label', 'value', 'click', 'expect']) {
      const value = c[key] ?? '';
      if (typeof value !== 'string' || value.length > 500 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value) || privateText(value))
        throw new InputError('Use short test values without credentials or hidden characters.');
      check[key] = value.trim();
    }
    if (!/^\/(?!\/)/.test(check.path) || /[\\?#]/.test(check.path) || new URL(check.path, url).origin !== url.origin)
      throw new InputError(c.id + ' needs a path starting with / and no query or fragment.');
    if (!check.expect || !!check.label !== !!check.value) throw new InputError(c.id + ' needs expected text and a value for any field to fill.');
    if (c.kind==='json') jsonTarget(check);
    return check;
  });
  if (!checks.length) throw new InputError('Set up at least one automated check.');
  return { url: url.origin, checks };
}

const review = detail => ({ state: 'review', detail });
const failed = detail => ({ state: 'failed', detail });
const passed = detail => ({ state: 'passed', detail });

export async function httpCheck(url, check, signal) {
  const response = await fetch(url, { redirect: 'manual', signal });
  if (response.status >= 300 && response.status < 400) return review('Redirected. Test the destination path directly.');
  if (!response.ok) return failed('Expected a successful response. Received HTTP ' + response.status + '.');
  const bytes = [];
  let size = 0;
  for await (const chunk of response.body || []) {
    size += chunk.length;
    if (size > 1024 * 1024) return review('Response exceeded 1 MiB. Choose a smaller endpoint.');
    bytes.push(chunk);
  }
  const body = Buffer.concat(bytes).toString('utf8');
  if (check.kind==='json') return jsonCheck(body,check);
  return body.includes(check.expect)
    ? passed('HTTP ' + response.status + ' contained “' + check.expect + '”.')
    : failed('HTTP ' + response.status + ' did not contain “' + check.expect + '”.');
}

// Optional capability of the trusted checkout. Never resolve dependencies from the mapped project.
export async function launchBrowser() {
  const { chromium } = await import('playwright-core');
  const env = { ...process.env };
  delete env.EVERSPEC_GITHUB_TOKEN;
  for (const channel of [undefined, 'chrome', 'msedge']) {
    try { return await chromium.launch({ channel, env, timeout: 8000 }); } catch {}
  }
  throw Error('Browser unavailable');
}

export async function browserCheck(browser, url, check, signal) {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
  const close = () => context.close().catch(() => {});
  signal.addEventListener('abort', close, { once: true });
  let phase = 'page load', blocked = false;
  try {
    if (signal.aborted) return review('Interrupted.');
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === url.origin) return route.continue();
      blocked = true;
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    if (!response) return review('The page did not return a response.');
    if (!response.ok()) return failed('Page returned HTTP ' + response.status() + '.');
    if (check.label) {
      phase = 'field “' + check.label + '”';
      await page.getByLabel(check.label, { exact: true }).fill(check.value);
    }
    if (check.click) {
      phase = 'button “' + check.click + '”';
      await page.getByRole('button', { name: check.click, exact: true }).click();
    }
    phase = 'visible text “' + check.expect + '”';
    await page.getByText(check.expect, { exact: true }).filter({ visible:true }).first().waitFor({ state: 'visible' });
    return passed('Confirmed ' + phase + '.');
  } catch (error) {
    if (blocked) return review('A cross-origin request was blocked. Check the local test environment.');
    if (phase !== 'page load' && error.name === 'TimeoutError') return failed('Timed out waiting for ' + phase + '.');
    return review('Could not complete ' + phase + '. Check the server and use unique labels.');
  } finally {
    signal.removeEventListener('abort', close);
    await close();
  }
}

export async function validate(plan, requirements, emit, signal, launch = launchBrowser, beforeCheck) {
  let browser, tried = false;
  let deadline = Date.now() + 120000;
  try {
    for (const req of requirements) {
      if (beforeCheck && !signal.aborted) {
        const start = Date.now();
        await beforeCheck();
        deadline += Date.now() - start;
      }
      if (signal.aborted) break;
      const check = plan.checks.find(c => c.id === req.id && c.title === req.title);
      if (!check || Date.now() > deadline) {
        emit({ id: req.id, ...review(check ? 'Run budget reached. Run again.' : 'No automated check. Review this requirement manually.') });
        continue;
      }
      const start = Date.now();
      emit({ id: req.id, state: 'running', detail: check.path });
      let result;
      try {
        if (check.kind === 'browser' && !tried) {
          tried = true;
          browser = await launch().catch(() => null);
        }
        const control = new AbortController();
        const abort = () => control.abort();
        signal.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(abort, 20000);
        try {
          const url = new URL(check.path, plan.url);
          if (signal.aborted) break;
          if (check.kind !== 'browser') result = await httpCheck(url, check, control.signal);
          else if (browser) result = await browserCheck(browser, url, check, control.signal);
          else result = review('Browser unavailable. Install playwright-core in the Everspec checkout and Chrome or Edge.');
        } finally {
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
        }
      } catch {
        result = review('The test server or runner was unavailable. Check the address and retry.');
      }
      if (!signal.aborted) emit({ id: req.id, ...result, ms: Date.now() - start });
    }
  } finally { await browser?.close().catch(() => {}); }
}
