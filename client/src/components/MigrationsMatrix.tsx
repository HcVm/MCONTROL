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
      setPreview({ name: m.fileName, code: result.content || 'Empty migration' });
    });
  }
  function apply(m: Migration, c: string) {
    if (!confirm((demo ? 'Simulate applying ' : 'Apply ') + m.fileName + ' to ' + c + '?')) return;
    run(async () => {
      await request(base + '/apply', { migrationId: m.id, environment: c });
      refresh();
    });
  }
  return (
    <Page
      title="Migrations"
      subtitle={data.length + ' files · ' + environments.length + ' environments'}
      error={issue || error}
      busy={busy || loading}
      refresh={refresh}
      actions={
        !demo && (
          <button className="btn btn-secondary" onClick={() => setCreating(!creating)}>
            <Plus size={15} />
            {creating ? 'Cancel' : 'New migration'}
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
          <input required name="description" placeholder="Migration description" pattern=".*\S.*" />
          <select name="templateType" aria-label="Template">
            <option value="blank">Blank SQL</option>
            <option value="create_table">Create table</option>
            <option value="add_column">Add column</option>
          </select>
          <button disabled={busy}>Create file</button>
        </form>
      )}
      <div className="op-bar">
        <input
          type="search"
          placeholder="Find migrations"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <select aria-label="Environment" value={env} onChange={(e) => setEnv(e.target.value)}>
          <option value="">All environments</option>
          {environments.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Migration status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="applied">Applied</option>
          <option value="failed">Failed</option>
          <option value="unavailable">Unavailable</option>
        </select>
      </div>
      {preview && (
        <section className="op-panel">
          <div className="tool-row">
            <strong>{preview.name}</strong>
            <button onClick={() => setPreview(undefined)}>Close</button>
          </div>
          <pre>{preview.code}</pre>
        </section>
      )}
      <section className="op-panel">
        <table>
          <thead>
            <tr>
              <th>Migration</th>
              {columns.map((c) => (
                <th key={c}>
                  {c}
                  <small>
                    {data.some((m) => m.environments[c]?.status === 'unavailable')
                      ? 'Unavailable'
                      : data.filter((m) => m.environments[c]?.status === 'applied').length +
                        ' / ' +
                        data.length +
                        ' applied'}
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
                    <td key={c} data-label={c}>
                      {state?.status === 'applied' ? (
                        <span className="ok" title={state.appliedAt}>
                          <Check size={15} /> Applied
                        </span>
                      ) : state && ['pending', 'failed'].includes(state.status) ? (
                        <button
                          className="pending"
                          disabled={busy || loading || !!error}
                          onClick={() => apply(m, c)}
                          aria-label={'Apply ' + m.name + ' to ' + c}
                        >
                          {state.status === 'failed' ? 'Failed · Retry' : 'Pending · Apply'}
                        </button>
                      ) : (
                        'Unavailable'
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <p>{loading ? 'Loading migrations…' : error ? 'Data unavailable.' : 'No matching migrations.'}</p>
        )}
      </section>
    </Page>
  );
}
