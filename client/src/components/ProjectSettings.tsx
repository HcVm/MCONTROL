import { tr } from '../language';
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
        <strong>{tr("Schema")}</strong>
        <button disabled={loading} onClick={refresh}>
          {tr("Refresh")}
        </button>
      </div>
      {error ? (
        <p role="alert">{tr(error)}</p>
      ) : loading ? (
        <p>{tr("Reading schema…")}</p>
      ) : data?.tables?.length ? (
        data.tables.map((t) => (
          <details key={t.name}>
            <summary>
              {t.name} {t.rows != null && ' · ' + t.rows + tr(' rows')}
            </summary>
            <p>{t.columns?.join(', ') || tr('No columns reported.')}</p>
          </details>
        ))
      ) : (
        <p>{tr("No tables found.")}</p>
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
        <h2>{tr("Project paths")}</h2>
        <div className="op-line">
          <FolderGit2 />
          {tr("Repository")}<code>{project.gitRepoPath}</code>
        </div>
        <div className="op-line">
          <Database />
          {tr("Migrations")}<code>{project.migrationsPath}</code>
        </div>
        {project.gitProvider && project.gitProvider !== 'none' && (
          <div className="op-line">
            {project.gitProvider} · {project.repoOwner}/{project.repoName}{' '}
            {project.gitToken && tr(' · Token configured')}
          </div>
        )}
        {project.webhooks?.map((w, i) => (
          <div className="op-line" key={i}>
            {w.name} · {w.triggerOn}
          </div>
        ))}
      </section>
      <section className="op-panel">
        <h2>{tr("Database")}</h2>
        {env ? (
          <>
            <div className="tool-row">
              <select aria-label={tr("Environment")} value={env} onChange={(e) => choose(e.target.value)}>
                {envs.map((k) => (
                  <option key={k} value={k}>{tr(k)}</option>
                ))}
              </select>
              {project.environments[env].db.type}
            </div>
            <Schema key={env} index={index} env={env} />
          </>
        ) : (
          <p>{tr("No environments configured.")}</p>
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
        ? tr('Invalidate the current token?')
        : action === 'access'
          ? enabled
            ? tr('Disable remote access?')
            : tr('Allow remote clients with a token?')
          : running
            ? tr('Stop the tunnel?')
            : tr('Start a public tunnel to the server?');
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
          <h2>{tr("Remote access")}</h2>
          {config.data && (
            <>
              <div className="op-line">
                <ShieldCheck />
                {enabled ? tr('Enabled') : tr('Disabled')} · {config.data.localIp}:{config.data.port}
              </div>
              <p>
                {tr("Rotate and save a token before first use. Remote clients can run commands on this host. Only share a token with trusted operators.")}
              </p>
              <div className="op-line">
                <button disabled={busy || config.loading || !!running} onClick={() => update('access')}>
                  {enabled ? tr('Disable') : tr('Enable')} {tr("remote access")}
                </button>
                <button disabled={busy} onClick={() => update('rotate')}>
                  {tr("Rotate token")}
                </button>
              </div>
            </>
          )}
          {token && (
            <div className="op-line">
              <span>{tr("Save this token now. It is shown once.")}</span>
              <code>{token}</code>
              <button onClick={() => setToken('')}>{tr("Hide token")}</button>
            </div>
          )}
        </section>
        <section className="op-panel">
          <h2>{tr("Public tunnel")}</h2>
          <p>{tr("Enable remote access first. Stop the tunnel before disabling remote access.")}</p>
          <div className="op-line">
            <button
              disabled={busy || tunnel.loading || !!tunnel.error || (!running && !enabled)}
              onClick={() => update('tunnel')}
            >
              {running ? tr('Stop') : tr('Start')} {tr("tunnel")}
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
    if (!connectionString) return report(tr('Enter the connection string first.'));
    setBusy(true);
    report('');
    try {
      const result = await request<{ latencyMs: number }>(projectApi(index) + 'db/test-connection', {
        dbConfig: { type: dbType, connectionString },
      });
      setTests({ ...tests, [env]: tr('Connected · ') + result.latencyMs + ' ms' });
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
      setReview(String(values.projectName));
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
      {demo && <p>{tr("Preview only. Use sample paths and names. Credentials are disabled.")}</p>}
      {error && <p role="alert">{tr(error)}</p>}
      <fieldset disabled={busy} className="op-split">
        <section className="op-panel">
          <h2>{clone ? tr('Clone repository') : tr('Register project')}</h2>
          <div className="setup-fields">
            <label>
              {tr("Project name")}
              <input required name="projectName" defaultValue={demo ? 'Sample shop' : ''} />
            </label>
            {clone ? (
              <>
                <label>
                  {tr("Git URL")}
                  <input
                    required
                    name="repoUrl"
                    defaultValue={demo ? 'https://example.invalid/store.git' : ''}
                  />
                </label>
                <label>
                  {tr("Destination folder")}
                  <input required name="outputPath" defaultValue={demo ? '/demo/new-store' : ''} />
                </label>
              </>
            ) : (
              <>
                <label>
                  {tr("Repository folder")}
                  <input name="gitRepoPath" required defaultValue={demo ? '/demo/shop' : ''} />
                </label>
                <label>
                  {tr("Migrations folder")}
                  <input name="migrationsPath" required defaultValue={demo ? '/demo/shop/db' : ''} />
                </label>
              </>
            )}
            <label>
              {tr("Database driver")}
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
                  {tr("Git provider")}
                  <select value={provider} onChange={(e) => select(e.target.value)}>
                    <option value="none">{tr("Local only")}</option>
                    <option value="github">GitHub</option>
                    <option value="gitlab">GitLab</option>
                  </select>
                </label>
                {provider !== 'none' && (
                  <>
                    <label>
                      {tr("Owner")}
                      <input name="repoOwner" required />
                    </label>
                    <label>
                      {tr("Repository")}
                      <input name="repoName" required />
                    </label>
                    <label>
                      {tr("Access token")}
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
              <h2>{tr("Connections")}</h2>
              {envs.map((env) => (
                <div className="setup-fields" key={env}>
                  <strong>{tr(env)}</strong>
                  <label>
                    {tr("Connection string")}
                    <input
                      name={env}
                      type="password"
                      autoComplete="off"
                      required={env === 'local'}
                      disabled={demo}
                      placeholder={demo ? tr('Sample database') : env === 'local' ? tr('Required') : tr('Optional')}
                      onChange={() => setTests({ ...tests, [env]: '' })}
                    />
                  </label>
                  <label>
                    {tr("API URL")}
                    <input name={env + 'Api'} type="url" placeholder="https://…" />
                  </label>
                  {!demo && (
                    <button type="button" onClick={(e) => test(env, e.currentTarget.form!)}>
                      {tr("Test")} {tr(env)}
                    </button>
                  )}
                  {tests[env]}
                </div>
              ))}
              <details>
                <summary>{tr("Deployment webhooks")}</summary>
                {hooks.map((h, i) => (
                  <div className="setup-fields" key={i}>
                    <input
                      required
                      aria-label={tr("Webhook name")}
                      placeholder={tr("Name")}
                      value={h.name}
                      onChange={(e) =>
                        setHooks(hooks.map((x) => (x === h ? { ...x, name: e.target.value } : x)))
                      }
                    />
                    <input
                      required
                      type="url"
                      placeholder="https://…"
                      aria-label={tr("Webhook URL")}
                      value={h.url}
                      onChange={(e) =>
                        setHooks(hooks.map((x) => (x === h ? { ...x, url: e.target.value } : x)))
                      }
                    />
                    <select
                      aria-label={tr("Webhook trigger")}
                      value={h.triggerOn}
                      onChange={(e) =>
                        setHooks(hooks.map((x) => (x === h ? { ...x, triggerOn: e.target.value } : x)))
                      }
                    >
                      <option value="migration_success">{tr("Migration success")}</option>
                      <option value="branch_checkout">{tr("Branch checkout")}</option>
                    </select>
                    <button type="button" onClick={() => setHooks(hooks.filter((x) => x !== h))}>
                      {tr("Remove")}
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
                    {tr("Add webhook")}
                  </button>
                </div>
              </details>
            </>
          )}
          {clone && (
            <>
              <h2>{tr("Destination")}</h2>
              <p>
                {tr("Use a new folder on the server. MCONTROL registers the cloned repository as a local project.")}
              </p>
            </>
          )}
          <div className="op-line">
            <button className="primary">
              {busy
                ? tr('Working…')
                : demo
                  ? tr('Preview settings')
                  : clone
                    ? tr('Clone and register')
                    : tr('Register project')}
            </button>
          </div>
          {review && <p role="status">{tr('Preview ready for ') + review + tr('. Nothing was saved.')}</p>}
        </section>
      </fieldset>
    </form>
  );
}
export function ProjectSettings({ project, projectIndex, onAddProject, onCloneProject, startAdding }: Props) {
  const [tab, choose] = useState(startAdding || !project ? 'Register' : 'Overview');
  return (
    <Page title={tr("Settings")} subtitle={project?.projectName || tr('Workspace')} error="">
      <nav className="tool-tabs">
        {['Overview', 'Register', 'Clone', 'Access'].map((t) => (
          <button
            key={t}
            disabled={t === 'Overview' && !project}
            aria-pressed={tab === t}
            onClick={() => choose(t)}
          >
            {tr(t)}
          </button>
        ))}
      </nav>
      {tab === 'Overview' && project ? (
        <Overview project={project} index={projectIndex} />
      ) : tab === 'Access' ? (
        demo ? (
          <section className="op-panel">
            <h2>{tr("Local simulation")}</h2>
            <p>{tr("Remote access and public tunnels are disabled in the demo.")}</p>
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
