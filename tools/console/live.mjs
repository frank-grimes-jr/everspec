// Only inspect launcher sources in this checkout. Project files are never code inputs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';

const styles = ['console','product','fleet','intelligence','workspace'].map(name=>name+'.css');
const scripts = ['console','navigation','product','agent-index','fleet','agent-center','agent-links',
  'intelligence','quality','roadmap','architecture','lifecycle','workspace','updates'].map(name=>name+'.js');
const directory = new URL('./',import.meta.url);
const digest = text=>createHash('sha256').update(text).digest('hex');

export function viewerSources() {
  const cache = new Map();
  function read(name,force) {
    const file = new URL(name,directory);
    const stat = fs.lstatSync(file,{bigint:true});
    if (!stat.isFile() || !stat.size) throw Error('Incomplete viewer source');
    const key = [stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join('/');
    if (force || cache.get(name)?.key!==key) {
      const text = fs.readFileSync(file,'utf8');
      cache.set(name,{key,text,hash:digest(text)});
    }
    return cache.get(name);
  }
  function scan(force) {
    const service = fs.readdirSync(directory).filter(n=>/^[a-z0-9-]+\.mjs$/.test(n)).sort()
      .concat(['serve','improvements','page-safety'].map(n=>'../../skills/everspec/assets/'+n+'.mjs'));
    const version = files=>digest(files.map(n=>n+':'+read(n,force).hash).join('\n'));
    return {ui:version(scripts),style:version(styles),service:version(service)};
  }
  function bundle(version) {
    const join = files=>files.map(name=>cache.get(name).text).join('\n');
    const css = join(styles);
    const script = '(() => { const css = '+JSON.stringify(css)+', installed = '+JSON.stringify(version)+';\n'+join(scripts)+'\n})();';
    new Script(script,{filename:'Everspec project interface'});
    return {script,css,version};
  }
  let current = bundle(scan(true));
  return {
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
