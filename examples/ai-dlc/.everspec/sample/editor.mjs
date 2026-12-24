// Illustrative storage adapter for the Coverage walkthrough. A second writer can overwrite the first.
export function save(store, text) {
  store.setItem('draft', text);
}

export function restore(store) {
  return store.getItem('draft');
}
