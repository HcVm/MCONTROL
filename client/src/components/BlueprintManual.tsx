import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Page } from './operations';
import { demo } from './operationsApi';
import './setup.css';
const topics = [
  [
    'environments',
    'Environments',
    'Check a service',
    'Select a project in the sidebar. Refresh the dashboard to check API and database latency for each environment. CPU and memory describe the server, while running tasks belong to the selected project.',
  ],
  [
    'git',
    'Git Pipeline',
    'Review changes',
    'Open a file diff, select the files you want and enter a commit message. Switch to Branches for checkout. Review local changes before merging or resetting.',
  ],
  [
    'tasks',
    'Tasks Console',
    'Run a task',
    'Select a script to inspect its output. Start runs it on the server. Pause freezes the output view only. Stop ends the process. Custom commands run with the server account’s permissions.',
  ],
  [
    'unifiedlogs',
    'Unified Logs',
    'Trace a request',
    'Filter messages by source or text. Pause while you inspect the output, then resume to see new lines.',
  ],
  [
    'dbexplorer',
    'DB Explorer',
    'Inspect rows',
    'Select an environment and a table. Use Filter rows to search the loaded results. Ctrl + Enter runs the query. Use the table preview for row actions and Schema to review inferred relationships.',
  ],
  [
    'migrations',
    'Migrations',
    'Review database changes',
    'Choose an environment and filter by Pending. Open a migration to read its contents before applying it. Unavailable means the server could not read that database.',
  ],
  [
    'env',
    'Env Editor',
    'Compare configuration',
    'Select a profile, edit values and review changed keys before saving. Audit lists missing keys. Adding an empty key does not copy a secret across profiles.',
  ],
  [
    'packages',
    'Packages',
    'Manage dependencies',
    'Choose Production or Development and enter a package name with an optional version. Review the package manager output before making another change.',
  ],
  [
    'docker',
    'Docker',
    'Inspect a container',
    'Search by image, name or port. Select a container to inspect its latest output. Restart affects the running service on the host.',
  ],
  [
    'webhooks',
    'Webhooks',
    'Inspect an event',
    'Format a JSON body, check the destination and send a POST. Inbox displays requests captured by the shared listener. Clearing it affects every project.',
  ],
  [
    'initializr',
    'Initializer',
    'Generate a starter',
    'Select a language, template, database and Git strategy. Use a new or empty folder. Review the generated README before installing dependencies.',
  ],
  [
    'settings',
    'Settings',
    'Connect a repository',
    'Register an existing local directory or clone a repository on the server. Confirm the migration directory and test database connections. Keep remote access disabled when unused.',
  ],
];
export function BlueprintManual({ navigate }: { navigate: (id: string) => void }) {
  const [search, find] = useState('');
  const visible = topics.filter((t) => t.join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Page title="Manual" subtitle="MCONTROL" error="">
      <div className="op-bar">
        <input
          type="search"
          placeholder="Search the manual"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <small>{visible.length} guides</small>
      </div>
      <div className="op-split setup">
        <section className="op-panel">
          {visible.map(([id, title, task, copy]) => (
            <details key={id} name="guides" open={visible.length === 1}>
              <summary>
                {title} · {task}
              </summary>
              <p>{copy}</p>
              <div className="op-line">
                <button onClick={() => navigate(id)}>
                  Open {title}
                  <ArrowUpRight />
                </button>
              </div>
            </details>
          ))}
          {!visible.length && <p>No matching guides.</p>}
        </section>
        <section className="op-panel">
          <h2>{demo ? 'Explore the demo' : 'Workspace essentials'}</h2>
          <p>
            {demo
              ? 'All changes stay in this tab. Reset demo restores the sample data. The demo cannot access your files, run shell commands or contact external services.'
              : 'The React client connects to the MCONTROL server on localhost:5000. Project paths are resolved on the server. Keep config.json and server_config.json out of version control.'}
          </p>
          <div className="op-line">
            <kbd>Ctrl + K</kbd> Find a tool
          </div>
          <div className="op-line">
            <kbd>Esc</kbd> Close the navigation menu
          </div>
          <details>
            <summary>Configuration and data flow</summary>
            <p>
              Each project maps a Git directory, a migrations folder and named environments. Each environment
              has a database driver, connection string and optional API URL.
            </p>
            <p>
              Scripts run in a separate process. The server keeps a rolling output buffer. Webhooks received
              at /api/webhooks/listener share one inbox across projects.
            </p>
          </details>
          <details>
            <summary>Remote access</summary>
            <p>
              Remote requests require an enabled server and a bearer token. Rotating a token invalidates the
              previous one. Use a trusted encrypted connection and stop the tunnel when finished.
            </p>
          </details>
        </section>
      </div>
    </Page>
  );
}
