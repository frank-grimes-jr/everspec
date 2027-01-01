// Only inspect launcher sources in this checkout. Project files are never code inputs.
import {Script} from 'node:vm';
import {viewerFiles,styles,scripts} from '../../skills/everspec/scripts/lib/version.mjs';

export function viewerSources() {
  const {cache,scan} = viewerFiles(new URL('./',import.meta.url));
  function bundle(version) {
    const join = files=>files.map(name=>cache.get(name).text).join('\n');
    const css = join(styles);
    const script = '(() => { const css = '+JSON.stringify(css)+', installed = '+JSON.stringify(version)+';\n'+join(scripts)+'\n})();';
    new Script(script,{filename:'Everspec project interface'});
    return {script,css,version};
  }
  let current = bundle(scan(true));
  return {
    get version() { return current.version; },
    get script() { return current.script; },
    check(force,refresh) {
      const version = scan(force), old = current;
      const restart = version.service!==old.version.service;
      // Keep a matching interface and service together until the new viewer starts.
      if (!restart && (version.ui!==old.version.ui || version.style!==old.version.style)) {
        current = bundle(version);
        try { refresh(); }
        catch (error) { current = old; throw error; }
      } else if (force && !restart) refresh();
      return {version,restart,css:current.css};
    }
  };
}
