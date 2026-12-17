import React, { useState } from 'react';

export const BlueprintManual: React.FC = () => {
  const [activeManualTab, setActiveManualTab] = useState<'architecture' | 'flows' | 'features' | 'extensions'>('architecture');

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>System Specification & Technical Blueprint</h2>
          <p style={styles.subtitle}>Complete architectural specifications, process lifecycles, data formats, and core mechanics</p>
        </div>
      </div>

      <div style={styles.layout}>
        {/* Navigation Panel */}
        <div className="glass-panel" style={styles.indexPanel}>
          <h3 style={styles.sectionTitle}>Manual Index</h3>
          <ul style={styles.indexList}>
            <li>
              <button
                onClick={() => setActiveManualTab('architecture')}
                style={{ ...styles.indexBtn, ...(activeManualTab === 'architecture' ? styles.indexBtnActive : {}) }}
              >
                🏗️ Core Architecture
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveManualTab('flows')}
                style={{ ...styles.indexBtn, ...(activeManualTab === 'flows' ? styles.indexBtnActive : {}) }}
              >
                ⚙️ Internal Execution Flows
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveManualTab('features')}
                style={{ ...styles.indexBtn, ...(activeManualTab === 'features' ? styles.indexBtnActive : {}) }}
              >
                🚀 Subsystem Operations
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveManualTab('extensions')}
                style={{ ...styles.indexBtn, ...(activeManualTab === 'extensions' ? styles.indexBtnActive : {}) }}
              >
                📊 Sockets, Formats & Schemas
              </button>
            </li>
          </ul>
        </div>

        {/* Content Area */}
        <div className="glass-panel" style={styles.contentPanel}>

          {/* TAB 1: ARCHITECTURE */}
          {activeManualTab === 'architecture' && (
            <section style={styles.section}>
              <h3 style={styles.sectionHeading}>🏗️ Core System Architecture & Subsystems</h3>
              <p style={styles.text}>
                Mission Control functions as a low-latency administration cockpit running locally. The system is designed to bypass the complexity of terminal workflows by bridging frontend reactive elements with a privileged backend execution layer.
              </p>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>Component Interaction Matrix</h4>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Subsystem</th>
                    <th style={styles.th}>Core Technology</th>
                    <th style={styles.th}>Security Boundary</th>
                    <th style={styles.th}>System Mechanics</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={styles.td}><strong>Client Shell</strong></td>
                    <td style={styles.td}>React 19 + Vite</td>
                    <td style={styles.td}>Browser Sandbox</td>
                    <td style={styles.td}>Manages local dashboard tabs, triggers control signals, saves auth headers in LocalStorage.</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><strong>API Controller</strong></td>
                    <td style={styles.td}>Express Router</td>
                    <td style={styles.td}>Local TCP / Auth Middleware</td>
                    <td style={styles.td}>Exposes REST interfaces, routes system actions, verifies remote access credentials.</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><strong>Process Streamer</strong></td>
                    <td style={styles.td}>child_process.spawn</td>
                    <td style={styles.td}>Privileged OS Shell</td>
                    <td style={styles.td}>Launches background scripts, maps running PIDs, pipes stdout/stderr buffers to log stream.</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><strong>Git Adapter</strong></td>
                    <td style={styles.td}>simple-git (raw bindings)</td>
                    <td style={styles.td}>Local Filesystem / Git CLI</td>
                    <td style={styles.td}>Audits repository states, stages hunks, creates tags, parses submodules commit trees.</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><strong>DB Interface Pool</strong></td>
                    <td style={styles.td}>pg, mysql2, mongodb drivers</td>
                    <td style={styles.td}>TCP Socket Credentials</td>
                    <td style={styles.td}>Establishes socket pooling, runs introspections, compiles CRUD actions.</td>
                  </tr>
                </tbody>
              </table>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>Cryptographic Security Protocol Design</h4>
              <p style={styles.text}>
                To support remote control from external devices safely, the application implements a hardened cryptographic layer:
              </p>
              <div style={styles.bulletList}>
                <div style={styles.bulletItem}>
                  <strong>Token Generation:</strong> Tokens are derived using node's cryptographically secure pseudo-random number generator (CSPRNG): <br />
                  <code>Token = crypto.randomBytes(32).toString('hex')</code> producing a high-entropy 256-bit hexadecimal string.
                </div>
                <div style={styles.bulletItem}>
                  <strong>One-Way Hash Protection:</strong> To protect the system against filesystem configuration read exploits, the token is never stored in plain text. Upon creation, it is hashed using SHA-256 and written to <code>server_config.json</code>: <br />
                  <code>Hash = crypto.createHash('sha256').update(plainToken).digest('hex')</code>.
                </div>
                <div style={styles.bulletItem}>
                  <strong>Transmission Constraints:</strong> The plaintext secret is cached strictly in memory and returned to the client <em>only once</em> during initialization or regeneration.
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: FLOWS */}
          {activeManualTab === 'flows' && (
            <section style={styles.section}>
              <h3 style={styles.sectionHeading}>⚙️ Internal Execution Flows & Sequence Logs</h3>

              <h4 style={styles.subHeading}>1. Timing-Attack Safe Authorization Sequence</h4>
              <p style={styles.text}>
                Standard string comparison operators (like <code>==</code> or <code>===</code>) evaluate character by character and return early on the first mismatch. This allows attackers to measure server latency down to the microsecond level to determine the characters of a token one by one. Mission Control mitigates timing-side-channel attacks by comparing hashes in constant time:
              </p>
              <div style={styles.flowBox}>
                <strong>Constant-Time Gateway Logic:</strong>
                <pre style={{ margin: '10px 0 0 0', fontFamily: 'monospace' }}>
                  {`// 1. Extract Bearer token from authorization headers
const incomingToken = req.headers.authorization.replace('Bearer ', '');

// 2. Derive SHA-256 hash of incoming payload to match length
const incomingHash = crypto.createHash('sha256').update(incomingToken).digest();
const storedHash = Buffer.from(config.remoteTokenHash, 'hex');

// 3. Evaluate matching bytes in constant-time (no short-circuiting)
const isValid = crypto.timingSafeEqual(incomingHash, storedHash);`}
                </pre>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>2. Asynchronous Process Execution & Logs Slicing Flow</h4>
              <p style={styles.text}>
                When spawning scripts or runners, they are executed as isolated child processes under the system shell. Standard outputs (stdout/stderr) are piped and captured in real-time, buffering logs while keeping memory usage flat:
              </p>
              <div style={styles.flowBox}>
                <strong>Subprocess Event Loop & Ring Caching:</strong>
                <pre style={{ margin: '10px 0 0 0', fontFamily: 'monospace' }}>
                  {`// 1. Spawning the script command under a shell execution layer
const child = spawn(command, { shell: true, env: process.env });

// 2. Event listener capturing stream chunks
child.stdout.on('data', (chunk) => {
  const newLines = chunk.toString('utf8').split('\\n');
  logBuffer.push(...newLines);
  
  // 3. Cache constraints - splice out oldest rows if buffer exceeds 500 lines
  if (logBuffer.length > 500) {
    logBuffer.splice(0, logBuffer.length - 500);
  }
});`}
                </pre>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>3. Secure Tunneling URL Parsing Lifecycle</h4>
              <p style={styles.text}>
                When Remote Settings are enabled, the server launches localtunnel as a background daemon mapped under project index <code>-1</code>. The backend captures the daemon's stdout stream, utilizes regex to match the public URL string, and updates the settings page in the UI:
              </p>
              <div style={styles.flowBox}>
                <code>
                  localtunnel child process stdout stream → matches /(https:\/\/[a-zA-Z0-9-.]+)/<br />
                  &nbsp;&nbsp;&nbsp;&nbsp;↳ Pattern matched → Save public tunnel URL to dashboard server state<br />
                  &nbsp;&nbsp;&nbsp;&nbsp;↳ Client queries config → Tunnel URL displays instantly in Settings HUD
                </code>
              </div>
            </section>
          )}

          {/* TAB 3: FEATURES */}
          {activeManualTab === 'features' && (
            <section style={styles.section}>
              <h3 style={styles.sectionHeading}>🚀 Detailed Subsystem Operations</h3>

              <h4 style={styles.subHeading}>1. Environment Variables Editor (.env) & Auditor</h4>
              <p style={styles.text}>
                The Environment Variables Subsystem reads, parses, and writes local configuration files.
              </p>
              <div style={styles.bulletList}>
                <div style={styles.bulletItem}>
                  <strong>Parser Logic:</strong> The backend scans the workspace directory for files matching the <code>.env*</code> pattern, parsing key-value pairs while preserving comments and spacing.
                </div>
                <div style={styles.bulletItem}>
                  <strong>Parity Matrix:</strong> Compares the keys present in all profiles (e.g. <code>.env.development</code>, <code>.env.production</code>) and dynamically identifies missing variables in specific profiles, offering one-click synchronization to propagate empty placeholder keys.
                </div>
                <div style={styles.bulletItem}>
                  <strong>Masking Engine:</strong> Evaluates key names against sensitive substrings (e.g. <code>PASS</code>, <code>SECRET</code>, <code>TOKEN</code>). If matched, values are rendered as masked password inputs by default, with toggles in the UI to display plaintext values safely.
                </div>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>2. Environment & Git Branch Selector</h4>
              <p style={styles.text}>
                Mission Control lets developers switch active context scopes and visualize repositories:
              </p>
              <div style={styles.bulletList}>
                <div style={styles.bulletItem}>
                  <strong>Environment Selector:</strong> Reads the active target profile inside `Sidebar.tsx`. Selecting different environments (e.g. `local`, `staging`, `production`) switches DB connection configurations and variables matrices.
                </div>
                <div style={styles.bulletItem}>
                  <strong>Branch Visualization & Ahead/Behind Counters:</strong> Calls the Git CLI using simple-git command arrays:
                  <pre style={{ margin: '8px 0', fontFamily: 'monospace' }}>{`git branch -a # Lists all branches
git rev-list --count main..feature_branch # Measures ahead commits count
git rev-list --count feature_branch..main # Measures behind commits count`}</pre>
                  This updates the Git Pipeline panels with exact sync markers compared to the target branch.
                </div>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>3. Docker Container Cockpit</h4>
              <p style={styles.text}>
                Orchestrates local services directly through system integrations:
              </p>
              <div style={styles.bulletList}>
                <div style={styles.bulletItem}>
                  <strong>Status Auditing:</strong> Express routes query the local Docker daemon socket or run command lines (<code>docker ps -a --format json</code>) to map container names, images, status flags, and ports.
                </div>
                <div style={styles.bulletItem}>
                  <strong>Live Logs Stream:</strong> Spawns stdout buffers streaming container outputs: <br />
                  <code>docker logs --tail 200 -f [container_id]</code>.
                </div>
                <td style={styles.td}>
                  <strong>Container Signaling:</strong> Triggers container operations (start, stop, restart) using Express POST routes.
                </td>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>4. Webhook Dispatcher & Local Listener HUD</h4>
              <p style={styles.text}>
                Tests and audits API webhooks:
              </p>
              <div style={styles.bulletList}>
                <div style={styles.bulletItem}>
                  <strong>Dispatcher:</strong> Sends HTTP POST requests with mock JSON payloads to targeted URLs. Measures response latencies using high-precision timestamps (<code>Date.now() - startTime</code>) and reports status codes, response headers, and body payloads.
                </div>
                <div style={styles.bulletItem}>
                  <strong>Listener:</strong> The wildcard endpoint <code>POST /api/webhooks/listener*</code> captures incoming requests, extracts headers, parameters, and payloads, and stores them in an in-memory queue (up to 100 entries) for inspection in the UI.
                </div>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>5. Project Initializr Scaffolder</h4>
              <p style={styles.text}>
                Bootstraps new application workspaces directly from templates:
              </p>
              <div style={styles.bulletList}>
                <div style={styles.bulletItem}>
                  <strong>Dynamic File Creator:</strong> Writes template trees (Express, React, Next.js, or HTMLboilerplates) to the specified system path. <br />
                  <strong>Dependency Installation:</strong> Spawns installation commands under process manager index <code>-2</code>:
                  <code>  npm install</code> or <code>pnpm install</code>, streaming execution progress directly to the UI.
                </div>
              </div>
            </section>
          )}

          {/* TAB 4: EXTENSIONS & FORMATS */}
          {activeManualTab === 'extensions' && (
            <section style={styles.section}>
              <h3 style={styles.sectionHeading}>📊 Protocols, Formats & Configuration Schemas</h3>

              <h4 style={styles.subHeading}>1. Workspace Targets Configuration (`config.json`)</h4>
              <p style={styles.text}>
                Stores directories and database credentials for project tracking:
              </p>
              <div style={styles.flowBox}>
                <pre style={{ margin: 0, fontFamily: 'monospace' }}>
                  {`[
  {
    "projectName": "Sample Project",
    "gitRepoPath": "/path/to/repo",
    "migrationsPath": "/path/to/repo/migrations",
    "environments": {
      "local": {
        "db": {
          "type": "postgres",
          "connectionString": "postgresql://postgres:root@localhost:5432/db"
        }
      }
    }
  }
]`}
                </pre>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>2. Database Migrations Schema</h4>
              <p style={styles.text}>
                Logs deployed migrations. The tracking table matches applied dates and execution results:
              </p>
              <div style={styles.flowBox}>
                <pre style={{ margin: 0, fontFamily: 'monospace' }}>
                  {`CREATE TABLE _mission_control_migrations (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  status VARCHAR(50) NOT NULL
);`}
                </pre>
              </div>

              <div style={styles.divider} />

              <h4 style={styles.subHeading}>3. Local Webhook Receiver Payload Schema</h4>
              <p style={styles.text}>
                Incoming request structures logged under the listener queue:
              </p>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Field</th>
                    <th style={styles.th}>Format Type</th>
                    <th style={styles.th}>Role / Function</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={styles.td}><code>method</code></td>
                    <td style={styles.td}>String (POST, GET, etc.)</td>
                    <td style={styles.td}>Identifies incoming HTTP verb</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><code>path</code></td>
                    <td style={styles.td}>String (sub-resource path)</td>
                    <td style={styles.td}>Audits targeted API webhook endpoints</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><code>headers</code></td>
                    <td style={styles.td}>Object (key-value dictionary)</td>
                    <td style={styles.td}>Inspects auth tokens, API versions, and request signatures</td>
                  </tr>
                  <tr>
                    <td style={styles.td}><code>body</code></td>
                    <td style={styles.td}>Object / Raw Buffer Text</td>
                    <td style={styles.td}>Validates webhook payload JSON data parameters</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '24px',
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
    marginBottom: '24px',
  },
  title: {
    fontSize: '24px',
    fontWeight: 500,
    color: 'var(--color-paper)',
    margin: 0,
  },
  subtitle: {
    fontSize: '14px',
    color: 'var(--color-smoke)',
    margin: '4px 0 0 0',
  },
  layout: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, 260px minmax(0, 1fr))',
    gap: '24px',
    height: 'var(--tool-height, calc(100vh - 140px))',
  },
  indexPanel: {
    padding: '20px',
    height: 'fit-content',
    display: 'flex',
    flexDirection: 'column',
  },
  contentPanel: {
    padding: '30px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  sectionTitle: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    fontWeight: 700,
    letterSpacing: '0.5px',
    margin: '0 0 16px 0',
    textTransform: 'uppercase',
  },
  indexList: {
    listStyleType: 'none',
    padding: 0,
    margin: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  indexBtn: {
    width: '100%',
    textAlign: 'left',
    background: 'transparent',
    border: '1px solid transparent',
    color: 'var(--color-mist)',
    padding: '10px 14px',
    borderRadius: '8px',
    fontSize: '13px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    fontFamily: 'var(--font-dm-sans)',
  },
  indexBtnActive: {
    background: 'rgba(255,255,255,0.05)',
    color: 'var(--color-paper)',
    borderColor: 'rgba(229, 229, 229, 0.08)',
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  sectionHeading: {
    fontSize: '18px',
    fontWeight: 600,
    color: 'var(--color-paper)',
    margin: 0,
  },
  subHeading: {
    fontSize: '14px',
    fontWeight: 600,
    color: 'var(--color-paper)',
    margin: '10px 0 0 0',
  },
  text: {
    fontSize: '14px',
    color: 'var(--color-bone)',
    lineHeight: '1.6',
    margin: 0,
  },
  divider: {
    height: '1px',
    background: 'rgba(229, 229, 229, 0.06)',
    margin: '10px 0',
  },
  flowBox: {
    background: 'rgba(10, 10, 10, 0.95)',
    border: '1px solid rgba(229,229,229,0.06)',
    borderRadius: '10px',
    padding: '16px',
    fontFamily: 'var(--font-geist)',
    fontSize: '12px',
    color: '#34d399',
    lineHeight: '1.6',
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
    marginTop: '10px',
  },
  th: {
    borderBottom: '1px solid rgba(229, 229, 229, 0.1)',
    color: 'var(--color-smoke)',
    textAlign: 'left',
    padding: '8px 12px',
    fontWeight: 600,
  },
  td: {
    borderBottom: '1px solid rgba(229, 229, 229, 0.05)',
    color: 'var(--color-bone)',
    padding: '8px 12px',
  },
  bulletList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  bulletItem: {
    fontSize: '13.5px',
    color: 'var(--color-bone)',
    lineHeight: '1.5',
  },
};
