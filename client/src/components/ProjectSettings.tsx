import { useState, type FormEvent } from 'react';
import { Database, FolderGit2, ShieldCheck } from 'lucide-react';
import { Page } from './operations';
import { demo, message, projectApi, request, useData } from './operationsApi';
import './setup.css';
interface Project {
  projectName: string;
  gitRepoPath: string;
  migrationsPath: string;
  gitProvider?: string;
  repoOwner?: string;
  repoName?: string;
  gitToken?: string;
  webhooks?: { name: string; triggerOn: string }[];
  environments: Record<string, { db: { type: string } }>;
}
interface Props {
  project?: Project;
  projectIndex: number;
  onAddProject: (data: object) => Promise<void>;
  onCloneProject: (data: object) => Promise<void>;
  startAdding: boolean;
}
function Schema({ index, env }: { index: number; env: string }) {
  const { data, error, loading, refresh } = useData<{
    tables: { name: string; columns?: string[]; rows?: number }[];
  }>(projectApi(index) + 'db/schema/' + encodeURIComponent(env));
  return (
    <>
      <div className="tool-row">
        <strong>Schema</strong>
        <button disabled={loading} onClick={refresh}>
          Refresh
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : loading ? (
        <p>Reading schema…</p>
      ) : data?.tables?.length ? (
        data.tables.map((t) => (
          <details key={t.name}>
            <summary>
              {t.name} {t.rows != null && ' · ' + t.rows + ' rows'}
            </summary>
            <p>{t.columns?.join(', ') || 'No columns reported.'}</p>
          </details>
        ))
      ) : (
        <p>No tables found.</p>
      )}
    </>
  );
}
function Overview({ project, index }: { project: Project; index: number }) {
  const envs = Object.keys(project.environments);
  const [env, choose] = useState(envs[0]);
  return (
    <div className="op-split setup">
      <section className="op-panel">
        <h2>Project paths</h2>
        <div className="op-line">
          <FolderGit2 />
          Repository<code>{project.gitRepoPath}</code>
        </div>
        <div className="op-line">
          <Database />
          Migrations<code>{project.migrationsPath}</code>
        </div>
        {project.gitProvider && project.gitProvider !== 'none' && (
          <div className="op-line">
            {project.gitProvider} · {project.repoOwner}/{project.repoName}{' '}
            {project.gitToken && ' · Token configured'}
          </div>
        )}
        {project.webhooks?.map((w, i) => (
          <div className="op-line" key={i}>
            {w.name} · {w.triggerOn}
          </div>
        ))}
      </section>
      <section className="op-panel">
        <h2>Database</h2>
        {env ? (
          <>
            <div className="tool-row">
              <select aria-label="Environment" value={env} onChange={(e) => choose(e.target.value)}>
                {envs.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              {project.environments[env].db.type}
            </div>
            <Schema key={env} index={index} env={env} />
          </>
        ) : (
          <p>No environments configured.</p>
        )}
      </section>
    </div>
  );
}
function Access() {
  const base = 'http://localhost:5000/api/system/';
  const config = useData<{ remoteAccessEnabled: boolean; localIp: string; port: number }>(
    base + 'remote-config',
  );
  const tunnel = useData<{ running: boolean; url: string }>(base + 'tunnel/status', 5000);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [error, report] = useState('');
  const enabled = config.data?.remoteAccessEnabled;
  const running = tunnel.data?.running;
  async function update(action: 'rotate' | 'access' | 'tunnel') {
    const question =
      action === 'rotate'
        ? 'Invalidate the current token?'
        : action === 'access'
          ? enabled
            ? 'Disable remote access?'
            : 'Allow remote clients with a token?'
          : running
            ? 'Stop the tunnel?'
            : 'Start a public tunnel to the server?';
    if (!confirm(question)) return;
    setBusy(true);
    report('');
    try {
      if (action === 'tunnel') {
        await request(base + 'tunnel/' + (running ? 'stop' : 'start'), {});
        tunnel.refresh();
      } else {
        const data = await request<{ remoteToken: string }>(
          base + 'remote-config',
          action === 'rotate' ? { regenerateToken: true } : { remoteAccessEnabled: !enabled },
        );
        if (action === 'rotate') setToken(data.remoteToken);
        config.refresh();
      }
    } catch (e) {
      report(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p role="alert" hidden={!error && !config.error && !tunnel.error}>
        {error || config.error || tunnel.error}
      </p>
      <div className="op-split setup">
        <section className="op-panel">
          <h2>Remote access</h2>
          {config.data && (
            <>
              <div className="op-line">
                <ShieldCheck />
                {enabled ? 'Enabled' : 'Disabled'} · {config.data.localIp}:{config.data.port}
              </div>
              <p>
                Rotate and save a token before first use. Remote clients can run commands on this host. Only
                share a token with trusted operators.
              </p>
              <div className="op-line">
                <button disabled={busy || config.loading || !!running} onClick={() => update('access')}>
                  {enabled ? 'Disable' : 'Enable'} remote access
                </button>
                <button disabled={busy} onClick={() => update('rotate')}>
                  Rotate token
                </button>
              </div>
            </>
          )}
          {token && (
            <div className="op-line">
              <span>Save this token now. It is shown once.</span>
              <code>{token}</code>
              <button onClick={() => setToken('')}>Hide token</button>
            </div>
          )}
        </section>
        <section className="op-panel">
          <h2>Public tunnel</h2>
          <p>Enable remote access first. Stop the tunnel before disabling remote access.</p>
          <div className="op-line">
            <button
              disabled={busy || tunnel.loading || !!tunnel.error || (!running && !enabled)}
              onClick={() => update('tunnel')}
            >
              {running ? 'Stop' : 'Start'} tunnel
            </button>
            {tunnel.data?.url}
          </div>
        </section>
      </div>
    </>
  );
}
const envs = ['local', 'staging', 'production'];
function Register({
  clone,
  index,
  submit,
}: {
  clone: boolean;
  index: number;
  submit: (data: object) => Promise<void>;
}) {
  const [provider, select] = useState('none');
  const [dbType, db] = useState('postgres');
  const [error, report] = useState('');
  const [busy, setBusy] = useState(false);
  const [tests, setTests] = useState<Record<string, string>>({});
  const [hooks, setHooks] = useState<{ name: string; url: string; triggerOn: string }[]>([]);
  const [review, setReview] = useState('');
  async function test(env: string, form: HTMLFormElement) {
    const connectionString = new FormData(form).get(env);
    if (!connectionString) return report('Enter the connection string first.');
    setBusy(true);
    report('');
    try {
      const result = await request<{ latencyMs: number }>(projectApi(index) + 'db/test-connection', {
        dbConfig: { type: dbType, connectionString },
      });
      setTests({ ...tests, [env]: 'Connected · ' + result.latencyMs + ' ms' });
    } catch {
      setTests({ ...tests, [env]: 'Connection failed' });
    } finally {
      setBusy(false);
    }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (demo) {
      setReview('Preview ready for ' + values.projectName + '. Nothing was saved.');
      return;
    }
    setBusy(true);
    report('');
    try {
      const environments = Object.fromEntries(
        envs
          .filter((k) => values[k])
          .map((k) => [
            k,
            { name: k, db: { type: dbType, connectionString: values[k] }, apiUrl: values[k + 'Api'] },
          ]),
      );
      await submit(
        clone
          ? { ...values, dbType }
          : {
              projectName: values.projectName,
              gitRepoPath: values.gitRepoPath,
              migrationsPath: values.migrationsPath,
              gitProvider: provider,
              repoOwner: values.repoOwner,
              repoName: values.repoName,
              gitToken: values.gitToken,
              webhooks: hooks,
              environments,
            },
      );
    } catch (e) {
      report(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="setup" onSubmit={save} onChange={() => setReview('')}>
      {demo && <p>Preview only. Use sample paths and names. Credentials are disabled.</p>}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy} className="op-split">
        <section className="op-panel">
          <h2>{clone ? 'Clone repository' : 'Register project'}</h2>
          <div className="setup-fields">
            <label>
              Project name
              <input required name="projectName" defaultValue={demo ? 'Sample shop' : ''} />
            </label>
            {clone ? (
              <>
                <label>
                  Git URL
                  <input
                    required
                    name="repoUrl"
                    defaultValue={demo ? 'https://example.invalid/store.git' : ''}
                  />
                </label>
                <label>
                  Destination folder
                  <input required name="outputPath" defaultValue={demo ? '/demo/new-store' : ''} />
                </label>
              </>
            ) : (
              <>
                <label>
                  Repository folder
                  <input name="gitRepoPath" required defaultValue={demo ? '/demo/shop' : ''} />
                </label>
                <label>
                  Migrations folder
                  <input name="migrationsPath" required defaultValue={demo ? '/demo/shop/db' : ''} />
                </label>
              </>
            )}
            <label>
              Database driver
              <select
                value={dbType}
                onChange={(e) => {
                  db(e.target.value);
                  setTests({});
                }}
              >
                <option value="postgres">PostgreSQL</option>
                <option value="mysql">MySQL</option>
                <option value="mongodb">MongoDB</option>
              </select>
            </label>
            {!clone && (
              <>
                <label>
                  Git provider
                  <select value={provider} onChange={(e) => select(e.target.value)}>
                    <option value="none">Local only</option>
                    <option value="github">GitHub</option>
                    <option value="gitlab">GitLab</option>
                  </select>
                </label>
                {provider !== 'none' && (
                  <>
                    <label>
                      Owner
                      <input name="repoOwner" required />
                    </label>
                    <label>
                      Repository
                      <input name="repoName" required />
                    </label>
                    <label>
                      Access token
                      <input disabled={demo} type="password" autoComplete="off" name="gitToken" />
                    </label>
                  </>
                )}
              </>
            )}
          </div>
        </section>
        <section className="op-panel">
          {!clone && (
            <>
              <h2>Connections</h2>
              {envs.map((env) => (
                <div className="setup-fields" key={env}>
                  <strong>{env}</strong>
                  <label>
                    Connection string
                    <input
                      name={env}
                      type="password"
                      autoComplete="off"
                      required={env === 'local'}
                      disabled={demo}
                      placeholder={demo ? 'Sample database' : env === 'local' ? 'Required' : 'Optional'}
                      onChange={() => setTests({ ...tests, [env]: '' })}
                    />
                  </label>
                  <label>
                    API URL
                    <input name={env + 'Api'} type="url" placeholder="https://…" />
                  </label>
                  {!demo && (
                    <button type="button" onClick={(e) => test(env, e.currentTarget.form!)}>
                      Test {env}
                    </button>
                  )}
                  {tests[env]}
                </div>
              ))}
              <details>
                <summary>Deployment webhooks</summary>
                {hooks.map((h, i) => (
                  <div className="setup-fields" key={i}>
                    <input
                      required
                      aria-label="Webhook name"
                      placeholder="Name"
                      value={h.name}
                      onChange={(e) =>
                        setHooks(hooks.map((x) => (x === h ? { ...x, name: e.target.value } : x)))
                      }
                    />
                    <input
                      required
                      type="url"
                      placeholder="https://…"
                      aria-label="Webhook URL"
                      value={h.url}
                      onChange={(e) =>
                        setHooks(hooks.map((x) => (x === h ? { ...x, url: e.target.value } : x)))
                      }
                    />
                    <select
                      aria-label="Webhook trigger"
                      value={h.triggerOn}
                      onChange={(e) =>
                        setHooks(hooks.map((x) => (x === h ? { ...x, triggerOn: e.target.value } : x)))
                      }
                    >
                      <option value="migration_success">Migration success</option>
                      <option value="branch_checkout">Branch checkout</option>
                    </select>
                    <button type="button" onClick={() => setHooks(hooks.filter((x) => x !== h))}>
                      Remove
                    </button>
                  </div>
                ))}
                <div className="op-line">
                  <button
                    type="button"
                    onClick={() =>
                      setHooks([...hooks, { name: '', url: '', triggerOn: 'migration_success' }])
                    }
                  >
                    Add webhook
                  </button>
                </div>
              </details>
            </>
          )}
          {clone && (
            <>
              <h2>Destination</h2>
              <p>
                Use a new folder on the server. MCONTROL registers the cloned repository as a local project.
              </p>
            </>
          )}
          <div className="op-line">
            <button className="primary">
              {busy
                ? 'Working…'
                : demo
                  ? 'Preview settings'
                  : clone
                    ? 'Clone and register'
                    : 'Register project'}
            </button>
          </div>
          {review && <p role="status">{review}</p>}
        </section>
      </fieldset>
    </form>
  );
}
export function ProjectSettings({ project, projectIndex, onAddProject, onCloneProject, startAdding }: Props) {
  const [tab, choose] = useState(startAdding || !project ? 'Register' : 'Overview');
  return (
    <Page title="Settings" subtitle={project?.projectName || 'Workspace'} error="">
      <nav className="tool-tabs">
        {['Overview', 'Register', 'Clone', 'Access'].map((t) => (
          <button
            key={t}
            disabled={t === 'Overview' && !project}
            aria-pressed={tab === t}
            onClick={() => choose(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === 'Overview' && project ? (
        <Overview project={project} index={projectIndex} />
      ) : tab === 'Access' ? (
        demo ? (
          <section className="op-panel">
            <h2>Local simulation</h2>
            <p>Remote access and public tunnels are disabled in the demo.</p>
          </section>
        ) : (
          <Access />
        )
      ) : (
        <Register
          key={tab}
          clone={tab === 'Clone'}
          index={projectIndex}
          submit={tab === 'Clone' ? onCloneProject : onAddProject}
        />
      )}
    </Page>
  );
}
