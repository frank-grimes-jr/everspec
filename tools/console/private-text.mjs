import { maskSecrets } from '../../skills/everspec/scripts/lib/health.mjs';

// The source scanner recognizes provider-specific formats. Short credentials in
// pasted headers, URLs and assignments need checks independent of entropy.
const header = /\b(?:authorization|(?:set-)?cookie)\s*:\s*\S|\bbearer\s+[a-z0-9._~+/-]{6,}/i;
const credential = /\b(?:password|passwd|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|token|secret)["']?\s*[:=]\s*["']?[^\s"'&,}]/i;
const userInfo = /:\/\/[^\s/@?#]+@/;

export function privateText(value) {
  return header.test(value) || credential.test(value) || userInfo.test(value) || maskSecrets(value) !== value;
}
