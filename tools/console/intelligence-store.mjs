// Private launcher data. The verified journal and independent receipts remain authoritative.
import fs from 'node:fs';
import path from 'node:path';
import { defaults, day, fingerprint } from './intelligence.mjs';
import { InputError } from './github.mjs';

const appId = 0x45565349; // EVSI
const schema = `
  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK(id=1), config TEXT NOT NULL, revision INTEGER NOT NULL, cleared INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE decisions (
    seq INTEGER PRIMARY KEY, id TEXT NOT NULL, kind TEXT NOT NULL, action TEXT NOT NULL,
    at INTEGER NOT NULL, signature TEXT NOT NULL, context TEXT NOT NULL, total INTEGER NOT NULL, failures INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX decisions_by_card ON decisions(id,seq);
  CREATE VIEW adoptions AS SELECT * FROM decisions WHERE action='adopt';

  CREATE TABLE validation_runs (id TEXT PRIMARY KEY, at INTEGER NOT NULL, revision TEXT) STRICT;
  CREATE INDEX runs_by_time ON validation_runs(at);
  CREATE TABLE check_results (
    run TEXT REFERENCES validation_runs ON DELETE CASCADE, criterion TEXT, digest TEXT,
    state TEXT NOT NULL CHECK(state IN ('passed','failed','review')), PRIMARY KEY(run,criterion)
  ) STRICT;
  CREATE INDEX checks_by_version ON check_results(criterion,digest);
  CREATE TABLE check_scopes (
    run TEXT, criterion TEXT, slice TEXT, feature TEXT NOT NULL, release TEXT NOT NULL,
    PRIMARY KEY(run,criterion,slice), FOREIGN KEY(run,criterion) REFERENCES check_results ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX checks_by_release ON check_scopes(release,run,criterion);

  CREATE TABLE activities (
    id TEXT PRIMARY KEY, seq INTEGER NOT NULL, at INTEGER NOT NULL, started INTEGER NOT NULL,
    session TEXT NOT NULL, role TEXT NOT NULL, source TEXT NOT NULL, state TEXT NOT NULL,
    slice TEXT, feature TEXT, release TEXT
  ) STRICT;
  CREATE INDEX activities_by_time ON activities(at);
  CREATE INDEX activities_by_scope ON activities(slice,at);
  CREATE VIEW sessions AS SELECT session,min(started) AS started,max(at) AS at,count(*) AS assignments
    FROM activities GROUP BY session;
  CREATE TABLE findings (
    id TEXT, seq INTEGER, at INTEGER NOT NULL, slice TEXT NOT NULL, kind TEXT NOT NULL, digest TEXT NOT NULL,
    PRIMARY KEY(id,seq)
  ) STRICT;
  CREATE INDEX findings_by_time ON findings(at);
  CREATE TABLE recommendations (
    id TEXT, signature TEXT, kind TEXT NOT NULL, context TEXT NOT NULL, slice TEXT, feature TEXT,
    release TEXT, finding TEXT, PRIMARY KEY(id,signature)
  ) STRICT;
  CREATE TABLE observations (
    seq INTEGER PRIMARY KEY, id TEXT NOT NULL, signature TEXT NOT NULL, at INTEGER NOT NULL,
    evidence TEXT NOT NULL, head TEXT, confidence TEXT NOT NULL, starter INTEGER NOT NULL,
    assignments INTEGER NOT NULL, sessions INTEGER NOT NULL, finished INTEGER NOT NULL,
    failures INTEGER NOT NULL, reviews INTEGER NOT NULL, checks INTEGER NOT NULL,
    FOREIGN KEY(id,signature) REFERENCES recommendations ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX observations_by_card ON observations(id,seq);
  CREATE INDEX observations_by_time ON observations(at);
  CREATE TABLE impact_metrics (
    observation INTEGER PRIMARY KEY REFERENCES observations ON DELETE CASCADE,
    adoption INTEGER NOT NULL REFERENCES decisions ON DELETE CASCADE,
    subsequent INTEGER NOT NULL, failed INTEGER NOT NULL
  ) STRICT;
`;

function requireValid(ok) {
  if (!ok) throw Error('Invalid Intelligence data');
}
export function configFor(input) {
  if (!input || !['enabled','agents','checks'].every(k => typeof input[k] === 'boolean') ||
    typeof input.release !== 'string' || !/^[a-zA-Z0-9_-]{0,64}$/.test(input.release) ||
    ![7,30,90].includes(input.days) || ![7,30,90,180].includes(input.retention))
    throw new InputError('Check the Observer settings and review history.');
  return Object.fromEntries(Object.keys(defaults).map(k => [k,input[k]]));
}
export const choices = ['approve','snooze','dismiss','restore','adopt'];
function validateHistory(rows) {
  requireValid(Array.isArray(rows) && rows.length <= 1000);
  for (const row of rows) {
    requireValid(row && ['id','context','signature'].every(k=>typeof row[k] === 'string') &&
      /^[a-f0-9]{64}$/.test(row.context) && ['skill','agent','outcome'].includes(row.kind) &&
      /^[a-f0-9]{24}$/.test(row.id) && /^[a-f0-9]{64}$/.test(row.signature) && choices.includes(row.action) &&
      [row.at,row.total,row.failures].every(n => Number.isSafeInteger(n) && n >= 0) &&
      Object.keys(row).every(k => ['id','kind','action','at','signature','context','total','failures'].includes(k)));
  }
  return rows;
}
const stat = file => fs.lstatSync(file,{throwIfNoEntry:false});
function regular(file) {
  const info = stat(file);
  if (info) requireValid(info.isFile() && info.nlink === 1);
  return info;
}
function readJson(file,limit) {
  const info = regular(file);
  if (!info) return;
  requireValid(info.size <= limit);
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
function decision(db,row) {
  db.prepare('INSERT INTO decisions(id,kind,action,at,signature,context,total,failures) VALUES(?,?,?,?,?,?,?,?)')
    .run(row.id,row.kind,row.action,row.at,row.signature,row.context,row.total,row.failures);
}

// One transaction covers the schema and the import. Never import the old files into an existing store.
function initialize(db,folder) {
  const legacy = path.join(folder,'intelligence.json');
  requireValid(!stat(legacy+'.lock'));
  const state = readJson(legacy,512*1024);
  requireValid(state === undefined || state?.version === 1);
  const config = state ? configFor(state.config) : defaults;
  db.exec(schema);
  db.prepare('INSERT INTO settings VALUES(1,?,0,0)').run(JSON.stringify(config));
  if (state) for (const row of validateHistory(state.history)) decision(db,row);
  if (config.enabled && config.checks) {
    const last = readJson(path.join(folder,'console.json'),1024*1024)?.lastRun;
    // No historic feature links are known for the pre-upgrade summary.
    if (last) recordRun(db,'legacy',last);
  }
  db.exec(`PRAGMA application_id=${appId}; PRAGMA user_version=1`);
}

function recordRun(db,id,{at,items},snapshot) {
  requireValid(Number.isSafeInteger(at) && at >= 0 && Array.isArray(items) && items.length > 0 && items.length <= 500);
  db.prepare('INSERT INTO validation_runs VALUES(?,?,?)').run(id,at,snapshot?.revision ?? null);
  const insert = db.prepare('INSERT INTO check_results VALUES(?,?,?,?)');
  for (const row of items) {
    requireValid(typeof row.id === 'string' && /^[\w][\w.-]{0,63}$/.test(row.id) &&
      (row.digest === null || (typeof row.digest === 'string' && /^[a-f0-9]{64}$/.test(row.digest))));
    insert.run(id,row.id,row.digest,row.state);
  }
  const link = db.prepare('INSERT INTO check_scopes VALUES(?,?,?,?,?)');
  for (const s of snapshot?.product.slices || []) {
    for (const key of new Set(s.stories.flatMap(story=>story.checks))) link.run(id,key,s.id,s.feature,s.release);
  }
}

function validationHistory(db,config,now) {
  if (!config.checks) return;
  // EXISTS keeps a criterion linked to several feature stories from counting twice.
  return db.prepare(`SELECT count(DISTINCT r.id) AS runs, count(*) FILTER(WHERE c.state='passed') AS passed,
      count(*) FILTER(WHERE c.state='failed') AS failed, count(*) FILTER(WHERE c.state='review') AS review
    FROM validation_runs r JOIN check_results c ON r.id=c.run
    WHERE r.at BETWEEN ? AND ? AND (?='' OR EXISTS (
      SELECT 1 FROM check_scopes s WHERE s.run=r.id AND s.criterion=c.criterion AND s.release=?
    ))`).get(now-config.days*day,now,config.release,config.release);
}

// Record only identifiers, digests and measures. No free-form labels, instructions, drafts or findings.
function capture(db,{activities,head,cards,snapshot},config,now,cleared) {
  const scopes = new Map(snapshot.product.slices.map(s=>[s.id,s]));
  const releases = new Set(snapshot.product.releases.map(r=>r.id));
  const start = Math.max(cleared,now-Math.min(config.days,config.retention)*day);
  const activity = db.prepare(`INSERT INTO activities VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET seq=excluded.seq,at=excluded.at,session=excluded.session,
      role=excluded.role,source=excluded.source,state=excluded.state,slice=excluded.slice,
      feature=excluded.feature,release=excluded.release WHERE seq<>excluded.seq`);
  const finding = db.prepare('INSERT INTO findings VALUES(?,?,?,?,?,?) ON CONFLICT(id,seq) DO NOTHING');
  for (const a of activities) {
    const s = scopes.get(a.slice);
    if (a.at < start || a.at > now || a.source === 'runner' || (a.slice && !s) ||
        (a.release && !releases.has(a.release)) || (config.release && config.release !== (s?.release ?? a.release))) continue;
    if (a.review) {
      if (a.finding) finding.run(a.id,a.seq,a.at,a.slice,a.finding.kind,fingerprint(a.finding));
      continue;
    }
    activity.run(a.id,a.seq,a.at,a.started,fingerprint([a.harness,a.session]),fingerprint([a.harness,a.agent]),
      a.source,a.state,s?.id ?? null,s?.feature ?? null,s?.release ?? a.release ?? null);
  }
  const previous = db.prepare('SELECT evidence FROM observations WHERE id=? ORDER BY seq DESC LIMIT 1');
  const recommend = db.prepare('INSERT INTO recommendations VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id,signature) DO NOTHING');
  const observe = db.prepare(`INSERT INTO observations(id,signature,at,evidence,head,confidence,starter,assignments,
    sessions,finished,failures,reviews,checks) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const impact = db.prepare(`INSERT INTO impact_metrics SELECT ?,seq,?,? FROM adoptions
    WHERE id=? ORDER BY seq DESC LIMIT 1`);
  for (const c of cards) {
    const evidence = fingerprint([c.signature,c.confidence,c.starter,c.samples,c.distinct,c.total,c.failures,
      c.reviewCount,c.checkCount,c.checks,c.evidence.map(a=>[a.id,a.seq]),c.outcome,c.delivery,c.impact]);
    if (previous.get(c.id)?.evidence === evidence) continue;
    const s = scopes.get(c.slice);
    recommend.run(c.id,c.signature,c.kind,c.context,c.slice ?? null,s?.feature ?? null,c.release ?? null,c.reviewId ?? null);
    const { lastInsertRowid } = observe.run(c.id,c.signature,now,evidence,head,c.confidence,Number(c.starter),
      c.samples,c.distinct,c.total,c.failures,c.reviewCount,c.checkCount);
    if (c.impact) impact.run(lastInsertRowid,c.impact.subsequent,c.impact.failed,c.id);
  }
}

function prune(db,cutoff) {
  for (const table of ['decisions','activities','findings','validation_runs','observations']) {
    const {changes} = db.prepare('DELETE FROM '+table+' WHERE at < ?').run(cutoff);
    if (changes && table === 'observations') db.exec(`DELETE FROM recommendations WHERE NOT EXISTS (
      SELECT 1 FROM observations o WHERE o.id=recommendations.id AND o.signature=recommendations.signature)`);
  }
}

function store(db,now) {
  const settings = db.prepare('SELECT config,revision,cleared FROM settings WHERE id=1').get();
  const config = configFor(JSON.parse(settings.config));
  prune(db,now-config.retention*day);
  const rows = db.prepare(`SELECT id,kind,action,at,signature,context,total,failures FROM decisions
    ORDER BY seq LIMIT 1001`).all().map(r=>({...r}));
  const state = {config,history:validateHistory(rows),revision:settings.revision};
  return {
    state,
    configure(next,clear,clearHistory) {
      db.prepare('UPDATE settings SET config=?,revision=revision+1,cleared=?')
        .run(JSON.stringify(next),clearHistory ? now+1 : settings.cleared);
      if (clear) db.exec('DELETE FROM decisions');
      if (clearHistory) db.exec('DELETE FROM validation_runs; DELETE FROM activities; DELETE FROM findings; DELETE FROM recommendations');
      prune(db,now-next.retention*day);
    },
    decide(row) {
      decision(db,row);
      db.exec(`DELETE FROM decisions WHERE seq <= (SELECT seq FROM decisions ORDER BY seq DESC LIMIT 1 OFFSET 1000);
        UPDATE settings SET revision=revision+1`);
    },
    record(id,run,snapshot) {
      if (config.enabled && config.checks) recordRun(db,id,run,snapshot);
    },
    observe(data) {
      capture(db,data,config,now,settings.cleared);
      return validationHistory(db,config,now);
    },
    export() {
      const data = {version:1,config};
      for (const table of ['decisions','validation_runs','check_results','check_scopes','activities',
        'findings','recommendations','observations','impact_metrics']) {
        data[table] = db.prepare('SELECT * FROM '+table).all();
      }
      return data;
    }
  };
}

// Short-lived connections let a stopped project be backed up as a folder. Serialize stale-tab
// checks with their writes, including across launcher processes. Never keep a lock across await.
export function withIntelligence(folder,now,work) {
  let db, created = false;
  const file = path.join(folder,'intelligence.db');
  try {
    requireValid(fs.lstatSync(folder).isDirectory());
    const existing = regular(file);
    for (const suffix of ['-journal','-wal','-shm']) requireValid(!regular(file+suffix) || existing);
    if (!existing) {
      fs.closeSync(fs.openSync(file,'wx',0o600));
      created = true;
    }
    // Deferred until after the launcher version guard. No SQLite dependency in the standalone map.
    const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
    db = new DatabaseSync(file);
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=2000; BEGIN IMMEDIATE');
    if (created) {
      initialize(db,folder);
      db.exec('COMMIT');
      created = false;
      db.exec('BEGIN IMMEDIATE');
    }
    requireValid(db.prepare('PRAGMA application_id').get().application_id === appId &&
      db.prepare('PRAGMA user_version').get().user_version === 1);
    const result = work(store(db,now));
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('Intelligence unavailable. Check the project database, legacy files and active writers.');
  } finally {
    // Closing rolls back an unfinished transaction, including a failed import.
    db?.close();
    if (created && regular(file)?.size === 0) fs.unlinkSync(file);
  }
}
