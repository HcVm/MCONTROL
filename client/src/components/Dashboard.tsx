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
  if (!project) return <div>No project selected</div>;

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>System Status & Health</h2>
          <p style={styles.subtitle}>Real-time metrics for {project.projectName} environments</p>
        </div>
        <button onClick={onRefresh} className="btn btn-primary" disabled={loading}>
          {loading ? 'Polling...' : '🔄 Refresh Health'}
        </button>
      </div>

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
                    <span className="badge-dot" /> Unknown
                  </span>
                )}
              </div>

              <div style={styles.metricSection}>
                <h4 style={styles.sectionHeading}>🗄️ Database Connection</h4>
                <div style={styles.metaRow}>
                  <span style={styles.metaLabel}>Engine Type:</span>
                  <span style={styles.metaValue}>{envConfig.db.type.toUpperCase()}</span>
                </div>
                {health ? (
                  <>
                    <div style={styles.metaRow}>
                      <span style={styles.metaLabel}>Status:</span>
                      <span style={dbConnected ? styles.textSuccess : styles.textError}>
                        {dbConnected ? 'CONNECTED' : 'FAILED'}
                      </span>
                    </div>
                    {dbConnected && (
                      <div style={styles.metaRow}>
                        <span style={styles.metaLabel}>Response Latency:</span>
                        <span style={styles.metaValue}>{dbLatency}ms</span>
                      </div>
                    )}
                    {dbError && (
                      <div style={styles.errorBox}>
                        <strong>Error:</strong> {dbError}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={styles.textMuted}>Waiting for poll status...</div>
                )}
              </div>

              <div style={styles.metricSection}>
                <h4 style={styles.sectionHeading}>🌐 API Status</h4>
                <div style={styles.metaRow}>
                  <span style={styles.metaLabel}>Endpoint URI:</span>
                  <span style={{ ...styles.metaValue, ...styles.codeText }}>
                    {envConfig.apiUrl || 'None'}
                  </span>
                </div>
                {envConfig.apiUrl ? (
                  health ? (
                    <>
                      <div style={styles.metaRow}>
                        <span style={styles.metaLabel}>HTTP Ping:</span>
                        <span
                          style={
                            apiStatus === 'healthy' ? styles.textSuccess : styles.textError
                          }
                        >
                          {apiStatus.toUpperCase()}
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
                    <div style={styles.textMuted}>Waiting for poll status...</div>
                  )
                ) : (
                  <div style={styles.textMuted}>No endpoint configured</div>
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
    maxWidth: '1200px',
    margin: '0 auto',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '32px',
  },
  title: {
    fontSize: '2rem',
    fontWeight: 700,
    letterSpacing: '-0.5px',
    marginBottom: '6px',
  },
  subtitle: {
    color: 'var(--text-muted)',
    fontSize: '1rem',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '24px',
  },
  card: {
    padding: '28px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid var(--border-color)',
    paddingBottom: '16px',
  },
  envTitle: {
    fontSize: '1.2rem',
    fontWeight: 700,
    letterSpacing: '1px',
    background: 'linear-gradient(90deg, #ffffff, var(--text-muted))',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
  metricSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  sectionHeading: {
    fontSize: '0.85rem',
    color: 'var(--text-muted)',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  metaRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '0.9rem',
  },
  metaLabel: {
    color: 'var(--text-muted)',
  },
  metaValue: {
    color: 'var(--text-main)',
    fontWeight: 500,
  },
  codeText: {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.8rem',
    background: 'rgba(255,255,255,0.05)',
    padding: '2px 6px',
    borderRadius: '4px',
    wordBreak: 'break-all',
  },
  textSuccess: {
    color: 'var(--accent-success)',
    fontWeight: 'bold',
  },
  textError: {
    color: 'var(--accent-error)',
    fontWeight: 'bold',
  },
  textMuted: {
    color: 'var(--text-muted)',
    fontSize: '0.85rem',
    fontStyle: 'italic',
  },
  errorBox: {
    background: 'rgba(239, 68, 68, 0.1)',
    border: '1px solid rgba(239, 68, 68, 0.2)',
    borderRadius: '8px',
    color: 'var(--accent-error)',
    padding: '12px',
    fontSize: '0.85rem',
    lineHeight: '1.4',
    wordBreak: 'break-all',
  },
};
