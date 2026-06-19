import React from 'react';

interface DashboardProps {
  project: any;
  healthData: Record<string, any> | null;
  loading: boolean;
  onRefresh: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  project,
  healthData,
  loading,
  onRefresh,
}) => {
  const [diagData, setDiagData] = React.useState<any>(null);
  const [killingPid, setKillingPid] = React.useState<string | null>(null);

  const fetchDiagnostics = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/system/diagnostics');
      if (res.ok) {
        const data = await res.json();
        setDiagData(data);
      }
    } catch {
      // ignore
    }
  };

  React.useEffect(() => {
    fetchDiagnostics();
    const timer = setInterval(fetchDiagnostics, 3000);
    return () => clearInterval(timer);
  }, []);

  const handleKillProcess = async (projectIndex: number, scriptName: string, key: string) => {
    setKillingPid(key);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptName })
      });
      if (res.ok) {
        fetchDiagnostics();
      } else {
        alert('Failed to kill process');
      }
    } catch {
      alert('Network error killing process');
    } finally {
      setKillingPid(null);
    }
  };

  if (!project) return <div>No target configured</div>;

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Deck Overview</h2>
          <p style={styles.subtitle}>Pre-dawn environment metrics for {project.projectName}</p>
        </div>
        <button onClick={onRefresh} className="btn btn-primary" disabled={loading}>
          {loading ? 'Polling...' : '🔄 Poll Deck'}
        </button>
      </div>

      {/* System Diagnostics & Active Processes HUD */}
      {diagData && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '24px', marginBottom: '32px' }}>
          {/* Health gauges */}
          <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-cards)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ ...styles.sectionHeading, margin: 0 }}>📟 System Health</h3>
            
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--color-mist)', marginBottom: '6px' }}>
                <span>CPU Load</span>
                <span style={{ fontWeight: 600, color: 'var(--color-paper)' }}>{diagData.cpuLoad}%</span>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '4px', height: '6px', overflow: 'hidden' }}>
                <div style={{ background: diagData.cpuLoad > 80 ? '#f87171' : '#34d399', width: `${diagData.cpuLoad}%`, height: '100%', transition: 'width 0.5s' }} />
              </div>
              <span style={{ fontSize: '11px', color: 'var(--color-smoke)' }}>{diagData.cpuCount} Cores Available</span>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--color-mist)', marginBottom: '6px' }}>
                <span>Memory Utilization</span>
                <span style={{ fontWeight: 600, color: 'var(--color-paper)' }}>{diagData.memoryUsage}%</span>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '4px', height: '6px', overflow: 'hidden' }}>
                <div style={{ background: diagData.memoryUsage > 90 ? '#f87171' : '#34d399', width: `${diagData.memoryUsage}%`, height: '100%', transition: 'width 0.5s' }} />
              </div>
              <span style={{ fontSize: '11px', color: 'var(--color-smoke)' }}>Used: {diagData.usedMemoryGB}GB / Total: {diagData.totalMemoryGB}GB</span>
            </div>

            <div style={{ borderTop: '1px solid rgba(229, 229, 229, 0.06)', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-smoke)' }}>
              <span>Host Uptime:</span>
              <span style={{ color: 'var(--color-bone)', fontFamily: 'var(--font-geist)' }}>
                {Math.floor(diagData.systemUptime / 3600)}h {Math.floor((diagData.systemUptime % 3600) / 60)}m
              </span>
            </div>
          </div>

          {/* Active Process HUD Table */}
          <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-cards)', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ ...styles.sectionHeading, margin: '0 0 12px 0' }}>⚙️ Running Tasks Cockpit</h3>
            
            <div style={{ flexGrow: 1, overflowY: 'auto', maxHeight: '160px' }}>
              {diagData.activeProcesses && diagData.activeProcesses.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(229,229,229,0.06)', textAlign: 'left', color: 'var(--color-smoke)' }}>
                      <th style={{ padding: '6px 4px', fontWeight: 500 }}>TASK NAME</th>
                      <th style={{ padding: '6px 4px', fontWeight: 500 }}>PID</th>
                      <th style={{ padding: '6px 4px', fontWeight: 500, textAlign: 'right' }}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diagData.activeProcesses.map((proc: any) => (
                      <tr key={proc.key} style={{ borderBottom: '1px solid rgba(229,229,229,0.03)', color: 'var(--color-bone)' }}>
                        <td style={{ padding: '8px 4px', fontWeight: 600 }}>💻 {proc.scriptName}</td>
                        <td style={{ padding: '8px 4px', fontFamily: 'var(--font-geist)', fontSize: '12px', color: 'var(--color-smoke)' }}>{proc.pid || 'N/A'}</td>
                        <td style={{ padding: '8px 4px', textAlign: 'right' }}>
                          <button
                            disabled={killingPid === proc.key}
                            onClick={() => handleKillProcess(proc.projectIndex, proc.scriptName, proc.key)}
                            style={{
                              background: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239,68,68,0.2)',
                              color: '#f87171',
                              borderRadius: '4px',
                              padding: '2px 8px',
                              fontSize: '11px',
                              cursor: 'pointer'
                            }}
                          >
                            {killingPid === proc.key ? 'Killing...' : 'Abort'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ color: 'var(--color-smoke)', fontStyle: 'italic', fontSize: '13px', paddingTop: '20px' }}>
                  No active background script runners detected.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div style={styles.grid}>
        {Object.entries(project.environments).map(([envName, envConfig]: [string, any]) => {
          const health = healthData ? healthData[envName] : null;
          const dbConnected = health?.db?.connected;
          const dbLatency = health?.db?.latencyMs;
          const dbError = health?.db?.error;
          const apiStatus = health?.api?.status;
          const apiLatency = health?.api?.latencyMs;

          return (
            <div key={envName} className="glass-panel" style={styles.card}>
              <div style={styles.cardHeader}>
                <h3 style={styles.envTitle}>{envName.toUpperCase()}</h3>
                {health ? (
                  dbConnected && (apiStatus === 'healthy' || apiStatus === 'N/A') ? (
                    <span className="badge badge-success">
                      <span className="badge-dot" /> Operational
                    </span>
                  ) : (
                    <span className="badge badge-error">
                      <span className="badge-dot" /> Degraded
                    </span>
                  )
                ) : (
                  <span className="badge badge-warning">
                    <span className="badge-dot" /> Awaiting
                  </span>
                )}
              </div>

              <div style={styles.metricSection}>
                <h4 style={styles.sectionHeading}>🗄️ Database Deck</h4>
                <div style={styles.metaRow}>
                  <span style={styles.metaLabel}>Engine:</span>
                  <span style={styles.metaValue}>{envConfig.db.type.toUpperCase()}</span>
                </div>
                {health ? (
                  <>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>Connection:</span>
                      <span style={dbConnected ? styles.textSuccess : styles.textError}>
                        {dbConnected ? 'Active' : 'Offline'}
                      </span>
                    </div>
                    {dbConnected && (
                      <div style={styles.metaRow}>
                        <span style={styles.metaLabel}>Ping:</span>
                        <span style={styles.metaValue}>{dbLatency}ms</span>
                      </div>
                    )}
                    {dbError && (
                      <div style={styles.errorBox}>
                        {dbError}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={styles.textMuted}>Connecting to driver...</div>
                )}
              </div>

              <div className="hairline-divider" style={{ margin: '8px 0' }} />

              <div style={styles.metricSection}>
                <h4 style={styles.sectionHeading}>🌐 API Status</h4>
                <div style={styles.metaRow}>
                  <span style={styles.metaLabel}>Endpoint:</span>
                  <span style={{ ...styles.metaValue, ...styles.codeText }}>
                    {envConfig.apiUrl || 'Unconfigured'}
                  </span>
                </div>
                {envConfig.apiUrl ? (
                  health ? (
                    <>
                      <div style={styles.metaRow}>
                        <span style={styles.metaLabel}>HTTP Status:</span>
                        <span
                          style={
                            apiStatus === 'healthy' ? styles.textSuccess : styles.textError
                          }
                        >
                          {apiStatus === 'healthy' ? 'Healthy' : 'Unreachable'}
                        </span>
                      </div>
                      {apiStatus === 'healthy' && (
                        <div style={styles.metaRow}>
                          <span style={styles.metaLabel}>Latency:</span>
                          <span style={styles.metaValue}>{apiLatency}ms</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={styles.textMuted}>Probing REST API...</div>
                  )
                ) : (
                  <div style={styles.textMuted}>No public route provided</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '40px',
    maxWidth: 'var(--page-max-width)',
    margin: '0 auto',
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '40px',
  },
  title: {
    fontSize: '2rem',
    fontWeight: 500,
    color: 'var(--color-paper)',
    fontFamily: 'var(--font-geist)',
  },
  subtitle: {
    color: 'var(--color-smoke)',
    fontSize: '15px',
    marginTop: '6px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '24px',
  },
  card: {
    padding: 'var(--card-padding)',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    borderRadius: 'var(--radius-cards)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    paddingBottom: '16px',
  },
  envTitle: {
    fontSize: '18px',
    fontWeight: 500,
    color: 'var(--color-paper)',
    fontFamily: 'var(--font-geist)',
  },
  metricSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  sectionHeading: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontWeight: 500,
    textTransform: 'uppercase',
    letterSpacing: '0.35px',
  },
  metaRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '15px',
  },
  metaLabel: {
    color: 'var(--color-mist)',
  },
  metaValue: {
    color: 'var(--color-bone)',
    fontWeight: 500,
  },
  codeText: {
    fontFamily: 'var(--font-geist)',
    fontSize: '14px',
    background: 'rgba(255, 255, 255, 0.03)',
    padding: '2px 8px',
    borderRadius: '6px',
    wordBreak: 'break-all',
  },
  textSuccess: {
    color: '#34d399',
    fontWeight: 500,
  },
  textError: {
    color: '#f87171',
    fontWeight: 500,
  },
  textMuted: {
    color: 'var(--color-smoke)',
    fontSize: '14px',
    fontStyle: 'italic',
  },
  errorBox: {
    background: 'rgba(239, 68, 68, 0.05)',
    border: '1px solid rgba(239, 68, 68, 0.1)',
    borderRadius: '8px',
    color: '#f87171',
    padding: '12px',
    fontSize: '14px',
    lineHeight: '1.4',
    wordBreak: 'break-all',
  },
};
