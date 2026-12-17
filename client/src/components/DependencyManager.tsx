import React, { useState, useEffect } from 'react';

interface DependencyManagerProps {
  projectIndex: number;
  project: any;
}

export const DependencyManager: React.FC<DependencyManagerProps> = ({ projectIndex }) => {
  const [dependencies, setDependencies] = useState<Record<string, string>>({});
  const [devDependencies, setDevDependencies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [packageName, setPackageName] = useState('');
  const [isDev, setIsDev] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Terminal log streaming state
  const [logs, setLogs] = useState<string[]>([]);
  const [showConsole, setShowConsole] = useState(false);

  const fetchDependencies = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/dependencies`);
      if (res.ok) {
        const data = await res.json();
        setDependencies(data.dependencies || {});
        setDevDependencies(data.devDependencies || {});
      } else {
        setErrorMsg('Failed to load project dependencies.');
      }
    } catch {
      setErrorMsg('Failed to connect to backend service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDependencies();
  }, [projectIndex]);

  // Log poller
  useEffect(() => {
    let interval: any;
    if (installing) {
      interval = setInterval(async () => {
        try {
          const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/dependency-install/logs`);
          if (res.ok) {
            const data = await res.json();
            setLogs(data.logs || []);
            // If the logs contain exited with code, stop polling
            const logsText = (data.logs || []).join('\n');
            if (logsText.includes('exited with code') || logsText.includes('Stop command sent')) {
              setInstalling(false);
              fetchDependencies();
            }
          }
        } catch {
          // ignore
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [installing, projectIndex]);

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packageName.trim()) return;
    setInstalling(true);
    setShowConsole(true);
    setLogs(['[Mission Control] Launching installer...\n']);
    setErrorMsg('');

    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/dependencies/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageName, isDev })
      });
      if (!res.ok) {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to trigger installation.');
        setInstalling(false);
      } else {
        setPackageName('');
      }
    } catch {
      setErrorMsg('Network error starting installation.');
      setInstalling(false);
    }
  };

  const handleUninstall = async (pkg: string) => {
    if (!confirm(`Are you sure you want to uninstall "${pkg}"?`)) return;
    setInstalling(true);
    setShowConsole(true);
    setLogs(['[Mission Control] Launching uninstaller...\n']);
    setErrorMsg('');

    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/dependencies/uninstall`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageName: pkg })
      });
      if (!res.ok) {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to trigger uninstallation.');
        setInstalling(false);
      }
    } catch {
      setErrorMsg('Network error starting uninstallation.');
      setInstalling(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Dependency Cockpit</h2>
          <p style={styles.subtitle}>Audit, install, and prune node dependencies visually without terminal access</p>
        </div>
      </div>

      <div style={styles.layout}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Search/Install Form */}
          <div className="glass-panel" style={styles.card}>
            <h3 style={styles.cardTitle}>Install Package</h3>
            <form onSubmit={handleInstall} style={styles.form}>
              <div style={{ display: 'flex', gap: '12px', width: '100%', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder="Package name (e.g. lodash, express)"
                  value={packageName}
                  onChange={(e) => setPackageName(e.target.value)}
                  disabled={installing}
                  style={styles.input}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={installing || !packageName.trim()}
                  style={styles.btn}
                >
                  {installing ? 'Installing...' : '📦 Install'}
                </button>
              </div>
              <label style={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={isDev}
                  onChange={(e) => setIsDev(e.target.checked)}
                  disabled={installing}
                  style={{ marginRight: '6px' }}
                />
                Install as devDependency (--save-dev)
              </label>
            </form>
          </div>

          {/* Log Stream Output Console */}
          {showConsole && (
            <div className="glass-panel" style={styles.consoleCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={styles.consoleTitle}>Package Manager Logs</h4>
                <button 
                  onClick={() => setShowConsole(false)}
                  className="btn btn-secondary" 
                  style={{ padding: '2px 8px', fontSize: '11px', height: 'auto' }}
                >
                  Hide
                </button>
              </div>
              <pre style={styles.consoleLog}>
                {logs.length > 0 ? logs.join('\n') : 'No output received yet.'}
              </pre>
            </div>
          )}

          {errorMsg && (
            <div className="glass-panel" style={styles.errorBanner}>
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Dependencies Lists */}
          <div style={styles.grid}>
            {/* Prod Deps */}
            <div className="glass-panel" style={styles.card}>
              <h3 style={styles.cardTitle}>Production Dependencies</h3>
              {loading ? (
                <div style={styles.loading}>Auditing packages...</div>
              ) : Object.keys(dependencies).length > 0 ? (
                <div style={styles.depList}>
                  {Object.entries(dependencies).map(([pkg, ver]) => (
                    <div key={pkg} style={styles.depRow}>
                      <div style={styles.depInfo}>
                        <span style={styles.depName}>{pkg}</span>
                        <span style={styles.depVer}>{ver}</span>
                      </div>
                      <button
                        onClick={() => handleUninstall(pkg)}
                        className="btn btn-secondary"
                        disabled={installing}
                        style={styles.uninstallBtn}
                        title="Uninstall package"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={styles.empty}>No production dependencies found.</div>
              )}
            </div>

            {/* Dev Deps */}
            <div className="glass-panel" style={styles.card}>
              <h3 style={styles.cardTitle}>Development Dependencies</h3>
              {loading ? (
                <div style={styles.loading}>Auditing packages...</div>
              ) : Object.keys(devDependencies).length > 0 ? (
                <div style={styles.depList}>
                  {Object.entries(devDependencies).map(([pkg, ver]) => (
                    <div key={pkg} style={styles.depRow}>
                      <div style={styles.depInfo}>
                        <span style={styles.depName}>{pkg}</span>
                        <span style={styles.depVer}>{ver}</span>
                      </div>
                      <button
                        onClick={() => handleUninstall(pkg)}
                        className="btn btn-secondary"
                        disabled={installing}
                        style={styles.uninstallBtn}
                        title="Uninstall package"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={styles.empty}>No devDependencies found.</div>
              )}
            </div>
          </div>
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
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  card: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  cardTitle: {
    fontSize: '15px',
    fontWeight: 700,
    color: 'var(--color-smoke)',
    letterSpacing: '0.5px',
    margin: 0,
    textTransform: 'uppercase',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  input: {
    flexGrow: 1,
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '10px',
    padding: '10px 14px',
    color: 'var(--color-bone)',
    fontSize: '14px',
    outline: 'none',
  },
  btn: {
    padding: '10px 24px',
    fontSize: '14px',
    borderRadius: 'var(--radius-pill)',
  },
  checkboxLabel: {
    display: 'flex',
    alignItems: 'center',
    fontSize: '13px',
    color: 'var(--color-mist)',
    cursor: 'pointer',
    alignSelf: 'flex-start',
  },
  consoleCard: {
    padding: '16px',
    background: 'rgba(15,15,15,0.85)',
  },
  consoleTitle: {
    fontSize: '13px',
    fontWeight: 600,
    color: 'var(--color-paper)',
    margin: 0,
  },
  consoleLog: {
    background: 'transparent',
    color: '#38bdf8',
    fontFamily: 'var(--font-geist)',
    fontSize: '12px',
    maxHeight: '150px',
    overflowY: 'auto',
    margin: '8px 0 0 0',
    whiteSpace: 'pre-wrap',
    lineHeight: '1.4',
  },
  errorBanner: {
    background: 'rgba(239,68,68,0.08)',
    border: '1px solid rgba(239,68,68,0.2)',
    padding: '14px',
    borderRadius: '10px',
    color: '#f87171',
    fontSize: '14px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, minmax(0, 1fr) minmax(0, 1fr))',
    gap: '24px',
  },
  depList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  depRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '8px 12px',
    background: 'rgba(255,255,255,0.01)',
    border: '1px solid rgba(229,229,229,0.03)',
    borderRadius: '8px',
  },
  depInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  depName: {
    fontSize: '14px',
    fontWeight: 500,
    color: 'var(--color-bone)',
  },
  depVer: {
    fontSize: '11px',
    color: 'var(--color-smoke)',
    background: 'rgba(255,255,255,0.05)',
    padding: '2px 8px',
    borderRadius: '9999px',
  },
  uninstallBtn: {
    padding: '4px 8px',
    fontSize: '12px',
    height: 'auto',
  },
  loading: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
  },
  empty: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
  },
};
