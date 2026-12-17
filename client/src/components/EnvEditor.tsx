import { tr } from '../language';
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Trash2, Plus } from 'lucide-react';
import { Page } from './operations';
import { projectApi, request, useData, message, demo } from './operationsApi';
type Vars = Record<string, string>;
interface Profile {
  fileName: string;
  variables: Vars;
}
interface Audit {
  gitIgnored: boolean;
  parityMismatches: { key: string; missingIn: string[] }[];
}
interface Scan {
  score: number;
  grade: string;
  alerts: { key?: string; file: string; message: string; type: string }[];
}
const sensitive = (key: string) =>
  /pass|secret|key|token|credential|auth|ssh|private|cert|signature|url|connection|dsn/i.test(key);
function AuditView({
  url,
  add,
  busy,
}: {
  url: string;
  add: (key: string, file: string) => void;
  busy: boolean;
}) {
  const audit = useData<Audit>(url + '/audit');
  const scan = useData<Scan>(url + '/scanner');
  return (
    <div className="op-split">
      <section className="op-panel">
        <h2>{tr("Missing variables")}</h2>
        {audit.error && <p role="alert">{audit.error}</p>}
        {audit.data && (
          <>
            <p>
              {audit.data.gitIgnored
                ? tr('An .env ignore rule was found.')
                : tr('Review .gitignore for environment files.')}
            </p>
            {audit.data.parityMismatches.length === 0 && <p>{tr("All profiles have the same keys.")}</p>}
            {audit.data.parityMismatches.map((m) => (
              <div className="op-line" key={m.key}>
                <code>{m.key}</code>
                {m.missingIn.map((file) => (
                  <button key={file} disabled={busy} onClick={() => add(m.key, file)}>
                    {tr("Add empty key to")} {file}
                  </button>
                ))}
              </div>
            ))}
          </>
        )}
      </section>
      <section className="op-panel">
        <h2>{tr("Configuration checks")}</h2>
        {scan.error && <p role="alert">{scan.error}</p>}
        {scan.data && (
          <>
            <p>
              {scan.data.score}{tr("/100 · Grade")} {scan.data.grade}
            </p>
            {scan.data.alerts.length === 0 && <p>{tr("No warnings from the scanner.")}</p>}
            {scan.data.alerts.map((a, i) => (
              <div className="op-line" key={i}>
                <strong>
                  {a.file} · {a.key} · {tr(a.type)}
                </strong>
                <span>{tr(a.message)}</span>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
export function EnvEditor({
  projectIndex,
  onDirty,
}: {
  projectIndex: number;
  onDirty: (v: boolean) => void;
}) {
  const url = projectApi(projectIndex) + 'env';
  const { data = [], error, loading, refresh } = useData<Profile[]>(url);
  const [selected, select] = useState('');
  const [draft, setDraft] = useState<Vars>();
  const [revealed, reveal] = useState<string[]>([]);
  const [search, find] = useState('');
  const [newKey, keyChange] = useState('');
  const [newValue, valueChange] = useState('');
  const [saving, save] = useState(false);
  const [issue, report] = useState('');
  const [audit, check] = useState(false);
  const file = data.find((f) => f.fileName === selected) ?? data[0];
  const original = file?.variables ?? {};
  const vars = draft ?? original;
  const keys = Object.keys(vars).filter((k) => k.toLowerCase().includes(search.toLowerCase()));
  const changes = [...new Set([...Object.keys(original), ...Object.keys(vars)])].filter(
    (k) => vars[k] !== original[k],
  );
  const dirty = changes.length > 0 || !!newKey || !!newValue;
  useEffect(() => {
    onDirty(dirty || saving);
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    if (dirty || saving) window.addEventListener('beforeunload', warn);
    return () => {
      onDirty(false);
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, saving, onDirty]);
  function reset() {
    setDraft(undefined);
    reveal([]);
    keyChange('');
    valueChange('');
    find('');
    report('');
  }
  async function write(name: string, variables: Vars, create = false) {
    save(true);
    report('');
    try {
      await request(url, {
        fileName: name,
        variables,
        create,
        previous: data.find((f) => f.fileName === name)?.variables,
      });
      reset();
      select(name);
      check(false);
      refresh();
    } catch (e) {
      report(message(e));
    } finally {
      save(false);
    }
  }
  function create() {
    const name = prompt(tr('New environment file name'), '.env.local')?.trim();
    if (!name) return;
    if (!/^\.env(?:\.[\w.-]+)?$/.test(name) || data.some((f) => f.fileName === name))
      return report(tr('Choose a new .env file name.'));
    write(name, {}, true);
  }
  const busy = saving || loading;
  return (
    <Page
      title={tr("Env Editor")}
      subtitle={data.length + tr(' profiles')}
      error={issue || error}
      busy={busy || dirty}
      refresh={() => {
        reset();
        check(false);
        refresh();
      }}
      actions={
        <button className="btn btn-secondary" disabled={busy || dirty || !!error} onClick={create}>
          <Plus size={15} />
          {tr("New file")}
        </button>
      }
    >
      <nav className="tool-tabs">
        <button aria-pressed={!audit} onClick={() => check(false)}>
          {tr("Variables")}
        </button>
        <button aria-pressed={audit} disabled={dirty || busy || !!error} onClick={() => check(true)}>
          {tr("Audit")}
        </button>
      </nav>
      {demo && <p>{tr("Use sample values only. Changes reset on reload.")}</p>}
      {audit ? (
        <AuditView
          url={url}
          busy={busy}
          add={(key, name) => {
            const f = data.find((x) => x.fileName === name);
            if (f && !Object.hasOwn(f.variables, key) && confirm(tr('Add an empty ') + key + tr(' to ') + name + '?'))
              write(name, { ...f.variables, [key]: '' });
          }}
        />
      ) : file ? (
        <>
          <div className="op-bar">
            <select
              aria-label={tr("Profile")}
              disabled={busy}
              value={file.fileName}
              onChange={(e) => {
                if (!dirty || confirm(tr('Discard unsaved changes?'))) {
                  reset();
                  select(e.target.value);
                }
              }}
            >
              {data.map((f) => (
                <option key={f.fileName}>{f.fileName}</option>
              ))}
            </select>
            <input
              type="search"
              placeholder={tr("Find keys")}
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <button disabled={busy || !dirty} onClick={reset}>
              {tr("Discard")}
            </button>
            <button
              className="primary"
              disabled={busy || !!error || !changes.length || !!newKey || !!newValue}
              onClick={() => {
                if (confirm(tr('Save ') + changes.join(', ') + tr(' to ') + file.fileName + '?'))
                  write(file.fileName, vars);
              }}
            >
              {saving ? tr('Saving…') : tr('Save changes (') + changes.length + ')'}
            </button>
          </div>
          <section className="op-panel">
            {keys.map((k) => (
              <div className="op-line env-line" key={k}>
                <code className={changes.includes(k) ? 'ok' : ''}>{k}</code>
                <input
                  disabled={busy}
                  aria-label={k}
                  autoComplete="off"
                  type={sensitive(k) && !revealed.includes(k) ? 'password' : 'text'}
                  value={vars[k]}
                  onChange={(e) => setDraft({ ...vars, [k]: e.target.value })}
                />
                {sensitive(k) && (
                  <button
                    aria-label={(revealed.includes(k) ? tr('Hide ') : tr('Reveal ')) + k}
                    onClick={() =>
                      reveal(revealed.includes(k) ? revealed.filter((x) => x !== k) : [...revealed, k])
                    }
                  >
                    {revealed.includes(k) ? <EyeOff /> : <Eye />}
                  </button>
                )}
                <button
                  disabled={busy}
                  aria-label={tr('Remove ') + k}
                  onClick={() => {
                    const next = { ...vars };
                    delete next[k];
                    setDraft(next);
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            {!keys.length && <p>{tr("No matching keys.")}</p>}
          </section>
          <form
            className="op-bar"
            onSubmit={(e) => {
              e.preventDefault();
              const k = newKey.trim();
              if (!/^[A-Za-z_][\w.-]*$/.test(k) || Object.hasOwn(vars, k) || k === '__proto__')
                return report(tr('Use a valid, unique variable name.'));
              setDraft({ ...vars, [k]: newValue });
              find('');
              keyChange('');
              valueChange('');
              report('');
            }}
          >
            <input
              required
              placeholder={tr("New key")}
              value={newKey}
              onChange={(e) => keyChange(e.target.value)}
            />
            <input
              placeholder={tr("Value")}
              type={sensitive(newKey) ? 'password' : 'text'}
              value={newValue}
              onChange={(e) => valueChange(e.target.value)}
            />
            <button disabled={busy || !newKey.trim()}>{tr("Add variable")}</button>
          </form>
        </>
      ) : (
        <p>{loading ? tr('Loading profiles…') : tr('No profiles loaded.')}</p>
      )}
    </Page>
  );
}
