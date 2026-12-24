import { restore } from './editor.mjs';

export async function recover(store, compare) {
  const text = restore(store);
  try {
    return { mode: 'comparison', versions: await compare(text) };
  } catch {
    return { mode: 'manual', text };
  }
}
