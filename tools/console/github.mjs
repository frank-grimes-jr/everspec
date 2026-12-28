import { maskSecrets } from '../../skills/everspec/scripts/lib/health.mjs';

export class InputError extends Error {}

export function repository(input) {
  const match = typeof input === 'string' && /^(?:https:\/\/github\.com\/|git@github\.com:)?([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100})\/?$/i.exec(input.trim());
  const name = match && match[2].replace(/\.git$/i, '');
  if (!name || /^\.+$/.test(name)) throw new InputError('Enter owner/repository or a GitHub.com repository URL without credentials.');
  return match[1] + '/' + name;
}

const clean = (value, limit) => maskSecrets(String(value || '').slice(0, limit))
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '�');

export async function github(repo, sha, request = fetch) {
  if (sha !== undefined && (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)))
    throw new InputError('Select a commit from the history.');
  const url = 'https://api.github.com/repos/' + repository(repo) + '/commits' + (sha ? '/' + sha : '?per_page=20');
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Everspec' };
  const token = process.env.EVERSPEC_GITHUB_TOKEN;
  if (token) headers.Authorization = 'Bearer ' + token;
  try {
    const response = await request(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (response.status === 409 && !sha) return { commits: [] };
    if ([401, 404].includes(response.status)) throw new InputError('Check the repository name and access. Private repositories need a read token on the launcher.');
    if ([403, 429].includes(response.status)) throw new InputError('GitHub denied access or reached its request limit. Check permissions or retry later.');
    if (!response.ok) throw new InputError('GitHub returned HTTP ' + response.status + '. Retry or open the repository on GitHub.');
    const parts = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 6 * 1024 * 1024) throw new InputError('This response is too large to preview. Open the repository on GitHub.');
      parts.push(chunk);
    }
    const data = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (!sha) return { commits: data.map(c => ({
      sha: c.sha, subject: clean(c.commit.message.split('\n')[0], 250),
      author: clean(c.commit.author?.name, 100), date: c.commit.author?.date,
    })) };
    if (data.sha !== sha || !Array.isArray(data.files)) throw Error();
    let budget = 180000;
    const files = data.files.slice(0, 60).map(f => {
      const raw = f.patch || '';
      const count = Math.min(raw.length, budget, 60000);
      budget -= count;
      return { path: clean(f.filename, 500), status: f.status, added: f.additions, removed: f.deletions,
        patch: clean(raw, count), clipped: count < raw.length };
    });
    return { files, partial: data.files.length > files.length || !!response.headers.get('link') };
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('Could not load GitHub data. Check the connection and repository name, then retry.');
  }
}
