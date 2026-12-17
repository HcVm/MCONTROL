import { tr } from '../language';
import { useState } from 'react';
import { FileCode2, Check, Plus } from 'lucide-react';
import { Page } from './operations';
import { projectApi, request, useData, message, demo } from './operationsApi';
interface Migration {
  id: string;
  name: string;
  fileName: string;
  environments: Record<string, { status: string; appliedAt?: string }>;
}
export function MigrationsMatrix({
  projectIndex,
  environments,
}: {
  projectIndex: number;
  environments: string[];
}) {
  const base = projectApi(projectIndex) + 'db/migrations';
  const { data = [], loading, error, refresh } = useData<Migration[]>(base);
  const [env, setEnv] = useState('');
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState<{ name: string; code: string }>();
  const columns = env ? [env] : environments;
  const visible = data.filter(
    (m) =>
      [m.id, m.fileName, m.name].join(' ').toLowerCase().includes(filter.toLowerCase()) &&
      (!status || columns.some((c) => m.environments[c]?.status === status)),
  );
  async function run(fn: () => Promise<void>) {
    setIssue('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  function view(m: Migration) {
    run(async () => {
      setPreview(undefined);
      const result = await request<{ content: string }>(base + '/' + encodeURIComponent(m.id) + '/content');
      setPreview({ name: m.fileName, code: result.content || tr('Empty migration') });
    });
  }
  function apply(m: Migration, c: string) {
    if (!confirm((demo ? tr('Simulate applying ') : tr('Apply ')) + m.fileName + tr(' to ') + tr(c) + '?')) return;
    run(async () => {
      await request(base + '/apply', { migrationId: m.id, environment: c });
      refresh();
    });
  }
  return (
    <Page
      title={tr("Migrations")}
      subtitle={data.length + tr(' files · ') + environments.length + tr(' environments')}
      error={issue || error}
      busy={busy || loading}
      refresh={refresh}
      actions={
        !demo && (
          <button className="btn btn-secondary" onClick={() => setCreating(!creating)}>
            <Plus size={15} />
            {creating ? tr('Cancel') : tr('New migration')}
          </button>
        )
      }
    >
      {creating && (
        <form
          className="op-bar"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run(async () => {
              await request(base + '/create', Object.fromEntries(form));
              setCreating(false);
              refresh();
            });
          }}
        >
          <input required name="description" placeholder={tr("Migration description")} pattern=".*\S.*" />
          <select name="templateType" aria-label={tr("Template")}>
            <option value="blank">{tr("Blank SQL")}</option>
            <option value="create_table">{tr("Create table")}</option>
            <option value="add_column">{tr("Add column")}</option>
          </select>
          <button disabled={busy}>{tr("Create file")}</button>
        </form>
      )}
      <div className="op-bar">
        <input
          type="search"
          placeholder={tr("Find migrations")}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <select aria-label={tr("Environment")} value={env} onChange={(e) => setEnv(e.target.value)}>
          <option value="">{tr("All environments")}</option>
          {environments.map((c) => (
            <option key={c} value={c}>{tr(c)}</option>
          ))}
        </select>
        <select aria-label={tr("Migration status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{tr("All statuses")}</option>
          <option value="pending">{tr("Pending")}</option>
          <option value="applied">{tr("Applied")}</option>
          <option value="failed">{tr("Failed migration")}</option>
          <option value="unavailable">{tr("Unavailable")}</option>
        </select>
      </div>
      {preview && (
        <section className="op-panel">
          <div className="tool-row">
            <strong>{preview.name}</strong>
            <button onClick={() => setPreview(undefined)}>{tr("Close")}</button>
          </div>
          <pre>{preview.code}</pre>
        </section>
      )}
      <section className="op-panel">
        <table>
          <thead>
            <tr>
              <th>{tr("Migration")}</th>
              {columns.map((c) => (
                <th key={c}>
                  {tr(c)}
                  <small>
                    {data.some((m) => m.environments[c]?.status === 'unavailable')
                      ? tr('Unavailable')
                      : data.filter((m) => m.environments[c]?.status === 'applied').length +
                        ' / ' +
                        data.length +
                        tr(' applied')}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((m) => (
              <tr key={m.id}>
                <td>
                  <button className="op-link" disabled={busy} onClick={() => view(m)}>
                    <FileCode2 size={16} />
                    {m.name}
                  </button>
                  <small>{m.id}</small>
                </td>
                {columns.map((c) => {
                  const state = m.environments[c];
                  return (
                    <td key={c} data-label={tr(c)}>
                      {state?.status === 'applied' ? (
                        <span className="ok" title={state.appliedAt}>
                          <Check size={15} /> {tr("Applied")}
                        </span>
                      ) : state && ['pending', 'failed'].includes(state.status) ? (
                        <button
                          className="pending"
                          disabled={busy || loading || !!error}
                          onClick={() => apply(m, c)}
                          aria-label={tr('Apply ') + m.name + tr(' to ') + tr(c)}
                        >
                          {state.status === 'failed' ? tr('Failed · Retry') : tr('Pending · Apply')}
                        </button>
                      ) : (
                        tr('Unavailable')
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <p>{loading ? tr('Loading migrations…') : error ? tr('Data unavailable.') : tr('No matching migrations.')}</p>
        )}
      </section>
    </Page>
  );
}
