import { useState } from 'react';
import { Package, Trash2 } from 'lucide-react';
import { Page } from './operations';
import { projectApi, request, useData, message, demo } from './operationsApi';
type Group = 'dependencies' | 'devDependencies';
interface Inventory {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  operation?: { running: boolean; logs: string[]; success?: boolean };
}
export function DependencyManager({ projectIndex }: { projectIndex: number }) {
  const base = projectApi(projectIndex) + 'dependencies';
  const [search, find] = useState('');
  const [group, choose] = useState('');
  const [name, type] = useState('');
  const [dev, setDev] = useState(false);
  const [issue, setIssue] = useState('');
  const [posting, post] = useState(false);
  const { data, loading, error, refresh } = useData<Inventory>(base, 2500);
  const operation = data?.operation;
  const busy = loading || posting || operation?.running;
  const groups: Group[] = ['dependencies', 'devDependencies'];
  const all = groups
    .flatMap((g) => Object.entries(data?.[g] ?? {}).map(([pkg, version]) => ({ pkg, version, g })))
    .sort((a, b) => a.pkg.localeCompare(b.pkg));
  const rows = all.filter(
    (x) =>
      (!group || x.g === group) && (x.pkg + ' ' + x.version).toLowerCase().includes(search.toLowerCase()),
  );
  async function change(pkg: string, remove = false) {
    if (!confirm((remove ? 'Remove ' : 'Install ') + pkg + (demo ? ' in the demo?' : ' in this project?')))
      return;
    post(true);
    setIssue('');
    try {
      await request(base + (remove ? '/uninstall' : '/install'), { packageName: pkg, isDev: dev });
      if (!remove) {
        type('');
        choose(dev ? 'devDependencies' : 'dependencies');
        find('');
      }
      refresh();
    } catch (e) {
      setIssue(message(e));
    } finally {
      post(false);
    }
  }
  return (
    <Page
      title="Packages"
      subtitle={all.length + ' dependencies'}
      error={issue || error}
      refresh={refresh}
      busy={loading || posting}
    >
      <form
        className="op-bar"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) change(name.trim());
        }}
      >
        <input
          required
          placeholder="Package name or name@version"
          value={name}
          onChange={(e) => type(e.target.value)}
        />
        <select
          aria-label="Install scope"
          value={dev ? 'dev' : 'prod'}
          onChange={(e) => setDev(e.target.value === 'dev')}
        >
          <option value="prod">Production</option>
          <option value="dev">Development</option>
        </select>
        <button className="primary" disabled={busy || !!error || !name.trim()}>
          Install
        </button>
      </form>
      {demo && <p>Simulated installs only. Try date-fns@4.1.0.</p>}
      {operation && (
        <details className="op-panel" open={operation.running || operation.success === false}>
          <summary>
            {operation.running ? 'In progress' : operation.success ? 'Completed' : 'Failed or stopped'} ·
            Package manager output
          </summary>
          <pre>{operation.logs.join('\n')}</pre>
        </details>
      )}
      <div className="op-bar">
        <input
          type="search"
          placeholder="Find packages or versions"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <select aria-label="Filter scope" value={group} onChange={(e) => choose(e.target.value)}>
          <option value="">All packages</option>
          <option value="dependencies">Production</option>
          <option value="devDependencies">Development</option>
        </select>
      </div>
      <section className="op-panel">
        {rows.map(({ pkg, g, version }) => (
          <div className="op-line package-line" key={g + pkg}>
            <strong>
              <Package /> {pkg}
            </strong>
            <code>{version}</code>
            <small>{g === 'dependencies' ? 'Production' : 'Development'}</small>
            <button aria-label={'Remove ' + pkg} disabled={busy || !!error} onClick={() => change(pkg, true)}>
              <Trash2 />
            </button>
          </div>
        ))}
        {!rows.length && <p>{loading ? 'Loading packages…' : 'No matching packages.'}</p>}
      </section>
    </Page>
  );
}
