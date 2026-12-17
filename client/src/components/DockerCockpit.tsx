import React, { useState, useEffect } from 'react';

export const DockerCockpit: React.FC = () => {
  const [containers, setContainers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Selected container logs
  const [selectedId, setSelectedId] = useState('');
  const [selectedName, setSelectedName] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchContainers = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('http://localhost:5000/api/docker/containers');
      if (res.ok) {
        const data = await res.json();
        if (data.error) {
          setErrorMsg(data.error);
        } else {
          setContainers(data.containers || []);
        }
      } else {
        setErrorMsg('Failed to connect to docker api.');
      }
    } catch {
      setErrorMsg('Failed to contact backend docker controller.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContainers();
  }, []);

  const handleAction = async (id: string, action: 'start' | 'stop' | 'restart') => {
    setActionLoading(`${id}_${action}`);
    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/docker/containers/${id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      if (res.ok) {
        await fetchContainers();
        if (selectedId === id) {
          fetchLogs(id, selectedName);
        }
      } else {
        const data = await res.json();
        setErrorMsg(data.error || `Failed to perform ${action} on container.`);
      }
    } catch {
      setErrorMsg('Network error executing container command.');
    } finally {
      setActionLoading(null);
    }
  };

  const fetchLogs = async (id: string, name: string) => {
    setSelectedId(id);
    setSelectedName(name);
    setLoadingLogs(true);
    try {
      const res = await fetch(`http://localhost:5000/api/docker/containers/${id}/logs`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      } else {
        setLogs(['Failed to fetch container logs.']);
      }
    } catch {
      setLogs(['Network error fetching container logs.']);
    } finally {
      setLoadingLogs(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Docker Container Cockpit</h2>
          <p style={styles.subtitle}>Audit, spin up, and troubleshoot local database or service containers</p>
        </div>
        <button onClick={fetchContainers} className="btn btn-primary" disabled={loading}>
          {loading ? 'Refreshing...' : '🔄 Refresh Containers'}
        </button>
      </div>

      {errorMsg && (
        <div className="glass-panel" style={styles.errorBanner}>
          ⚠️ {errorMsg}
        </div>
      )}

      <div style={styles.layout}>
        {/* Left Column: Container Matrix */}
        <div className="glass-panel" style={styles.matrixPanel}>
          <h3 style={styles.sectionTitle}>Local Containers ({containers.length})</h3>
          {loading ? (
            <div style={styles.loading}>Scanning docker daemon...</div>
          ) : containers.length > 0 ? (
            <div style={styles.containersList}>
              {containers.map((c) => {
                const isRunning = String(c.status).toLowerCase().includes('up') || String(c.status).toLowerCase().includes('running');
                return (
                  <div key={c.id} style={styles.containerCard}>
                    <div style={styles.cardHeader}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span 
                          style={{
                            ...styles.statusIndicator,
                            backgroundColor: isRunning ? '#10b981' : '#6b7280'
                          }} 
                        />
                        <span style={styles.containerName}>{c.name}</span>
                      </div>
                      <span style={styles.containerId}>{c.id.substring(0, 12)}</span>
                    </div>

                    <div style={styles.containerDetails}>
                      <div style={styles.detailRow}>
                        <span style={styles.detailLabel}>Image:</span>
                        <span style={styles.detailVal}>{c.image}</span>
                      </div>
                      <div style={styles.detailRow}>
                        <span style={styles.detailLabel}>Status:</span>
                        <span style={styles.detailVal}>{c.status}</span>
                      </div>
                      <div style={styles.detailRow}>
                        <span style={styles.detailLabel}>Ports:</span>
                        <span style={styles.detailVal}>{c.ports || 'None'}</span>
                      </div>
                    </div>

                    <div style={styles.actionsRow}>
                      <button
                        onClick={() => fetchLogs(c.id, c.name)}
                        className="btn btn-secondary"
                        style={styles.actionBtn}
                      >
                        📄 Logs
                      </button>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {isRunning ? (
                          <button
                            onClick={() => handleAction(c.id, 'stop')}
                            disabled={actionLoading !== null}
                            className="btn btn-secondary"
                            style={{ ...styles.actionBtn, color: '#f87171' }}
                          >
                            {actionLoading === `${c.id}_stop` ? 'Stopping...' : 'Stop'}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleAction(c.id, 'start')}
                            disabled={actionLoading !== null}
                            className="btn btn-secondary"
                            style={{ ...styles.actionBtn, color: '#4ade80' }}
                          >
                            {actionLoading === `${c.id}_start` ? 'Starting...' : 'Start'}
                          </button>
                        )}
                        <button
                          onClick={() => handleAction(c.id, 'restart')}
                          disabled={actionLoading !== null}
                          className="btn btn-secondary"
                          style={styles.actionBtn}
                        >
                          {actionLoading === `${c.id}_restart` ? 'Restarting...' : 'Restart'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={styles.empty}>No local Docker containers found on this host.</div>
          )}
        </div>

        {/* Right Column: Interactive Log terminal */}
        <div className="glass-panel" style={styles.logPanel}>
          <h3 style={styles.sectionTitle}>Container Output: {selectedName || 'Select a container'}</h3>
          {selectedId ? (
            <div style={styles.logsContainer}>
              {loadingLogs ? (
                <div style={styles.loading}>Retrieving tail logs...</div>
              ) : logs.length > 0 ? (
                <pre style={styles.logsConsole}>
                  {logs.join('\n')}
                </pre>
              ) : (
                <div style={styles.empty}>Empty log stream.</div>
              )}
            </div>
          ) : (
            <div style={styles.empty}>Click on "Logs" for any container to inspect output.</div>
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
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    gridTemplateColumns: 'var(--tool-columns, minmax(0, 1fr) minmax(0, 1fr))',
    gap: '24px',
    height: 'var(--tool-height, calc(100vh - 120px))',
  },
  matrixPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  },
  logPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  sectionTitle: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    fontWeight: 700,
    letterSpacing: '0.5px',
    margin: '0 0 16px 0',
    textTransform: 'uppercase',
  },
  containersList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  containerCard: {
    background: 'rgba(255, 255, 255, 0.01)',
    border: '1px solid rgba(229, 229, 229, 0.04)',
    borderRadius: '12px',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusIndicator: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
  },
  containerName: {
    fontSize: '15px',
    fontWeight: 500,
    color: 'var(--color-paper)',
  },
  containerId: {
    fontFamily: 'var(--font-geist)',
    fontSize: '12px',
    color: 'var(--color-smoke)',
  },
  containerDetails: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    background: 'var(--color-void)',
    padding: '10px 14px',
    borderRadius: '8px',
  },
  detailRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '13px',
  },
  detailLabel: {
    color: 'var(--color-smoke)',
  },
  detailVal: {
    color: 'var(--color-bone)',
    fontWeight: 500,
    wordBreak: 'break-all',
    maxWidth: '220px',
    textAlign: 'right',
  },
  actionsRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionBtn: {
    padding: '4px 10px',
    fontSize: '12px',
    height: 'auto',
  },
  logsContainer: {
    flexGrow: 1,
    overflow: 'auto',
    background: 'rgba(10, 10, 10, 0.9)',
    borderRadius: '10px',
    padding: '16px',
    border: '1px solid rgba(229,229,229,0.06)',
  },
  logsConsole: {
    background: 'transparent',
    color: '#34d399',
    fontFamily: 'var(--font-geist)',
    fontSize: '12px',
    margin: 0,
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
    marginBottom: '16px',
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
