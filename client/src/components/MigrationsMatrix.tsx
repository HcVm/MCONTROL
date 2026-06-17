import React, { useState } from 'react';

interface MigrationMatrixItem {
  id: string;
  name: string;
  fileName: string;
  type: 'sql' | 'mongodb';
  environments: Record<
    string,
    {
      status: 'applied' | 'pending' | 'failed';
      appliedAt?: string;
    }
  >;
}

interface MigrationsMatrixProps {
  project: any;
  migrations: MigrationMatrixItem[];
  loading: boolean;
  onRefresh: () => void;
  onApplyMigration: (migrationId: string, envName: string) => Promise<void>;
}

export const MigrationsMatrix: React.FC<MigrationsMatrixProps> = ({
  project,
  migrations,
  loading,
  onRefresh,
  onApplyMigration,
}) => {
  const [applying, setApplying] = useState<Record<string, boolean>>({});

  if (!project) return <div>No project selected</div>;

  const handleApply = async (migrationId: string, envName: string) => {
    const key = `${migrationId}-${envName}`;
    setApplying((prev) => ({ ...prev, [key]: true }));
    try {
      await onApplyMigration(migrationId, envName);
    } finally {
      setApplying((prev) => ({ ...prev, [key]: false }));
    }
  };

  const envList = Object.keys(project.environments);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Database Migrations Matrix</h2>
          <p style={styles.subtitle}>Check and align database schemes across deployment stages</p>
        </div>
        <button onClick={onRefresh} className="btn btn-primary" disabled={loading}>
          {loading ? 'Scanning DBs...' : '🔄 Scan Database Tables'}
        </button>
      </div>

      <div className="glass-panel" style={styles.tableContainer}>
        {migrations.length > 0 ? (
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeaderRow}>
                <th style={styles.th}>Migration ID & Description</th>
                <th style={styles.th}>Type</th>
                {envList.map((env) => (
                  <th key={env} style={{ ...styles.th, textAlign: 'center' }}>
                    {env.toUpperCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {migrations.map((item) => (
                <tr key={item.id} style={styles.tr}>
                  <td style={styles.td}>
                    <div style={styles.migrationId}>{item.id}</div>
                    <div style={styles.migrationName}>{item.name}</div>
                  </td>
                  <td style={styles.td}>
                    <span style={styles.typeLabel}>{item.type.toUpperCase()}</span>
                  </td>
                  {envList.map((env) => {
                    const statusObj = item.environments[env] || { status: 'pending' };
                    const isPending = statusObj.status === 'pending';
                    const isFailed = statusObj.status === 'failed';
                    const isApplied = statusObj.status === 'applied';
                    
                    const applyingKey = `${item.id}-${env}`;
                    const isApplying = applying[applyingKey];

                    return (
                      <td key={env} style={{ ...styles.td, textAlign: 'center' }}>
                        {isApplied && (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <span className="badge badge-success">
                              <span className="badge-dot" /> Applied
                            </span>
                            {statusObj.appliedAt && (
                              <span style={styles.timestamp}>
                                {new Date(statusObj.appliedAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        )}

                        {isFailed && (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                            <span className="badge badge-error">
                              <span className="badge-dot" /> Failed
                            </span>
                            <button
                              onClick={() => handleApply(item.id, env)}
                              className="btn btn-secondary"
                              style={styles.actionBtn}
                              disabled={isApplying}
                            >
                              {isApplying ? 'Retrying...' : 'Retry'}
                            </button>
                          </div>
                        )}

                        {isPending && (
                          <button
                            onClick={() => handleApply(item.id, env)}
                            className="btn btn-primary"
                            style={styles.actionBtn}
                            disabled={isApplying}
                          >
                            {isApplying ? 'Applying...' : 'Apply'}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div style={styles.empty}>
            No migrations found. Add migration files (`.sql` or `.js` / `.ts`) to:
            <code style={styles.code}>{project.migrationsPath}</code>
          </div>
        )}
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
  tableContainer: {
    overflowX: 'auto',
    borderRadius: '12px',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  tableHeaderRow: {
    borderBottom: '1px solid var(--border-color)',
    background: 'rgba(255, 255, 255, 0.02)',
  },
  th: {
    padding: '16px 24px',
    fontSize: '0.85rem',
    fontWeight: 600,
    textTransform: 'uppercase',
    color: 'var(--text-muted)',
    letterSpacing: '0.5px',
  },
  tr: {
    borderBottom: '1px solid var(--border-color)',
    transition: 'var(--transition-smooth)',
  },
  td: {
    padding: '20px 24px',
    verticalAlign: 'middle',
  },
  migrationId: {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.8rem',
    color: 'var(--secondary)',
    marginBottom: '4px',
  },
  migrationName: {
    fontSize: '0.95rem',
    fontWeight: 500,
  },
  typeLabel: {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.8rem',
    background: 'rgba(255, 255, 255, 0.06)',
    padding: '2px 8px',
    borderRadius: '4px',
    color: 'var(--text-muted)',
  },
  actionBtn: {
    padding: '6px 12px',
    fontSize: '0.8rem',
  },
  timestamp: {
    fontSize: '0.7rem',
    color: 'var(--text-muted)',
    marginTop: '4px',
  },
  empty: {
    textAlign: 'center',
    padding: '40px',
    color: 'var(--text-muted)',
    fontSize: '0.95rem',
  },
  code: {
    display: 'block',
    margin: '12px auto 0',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.8rem',
    background: 'rgba(255, 255, 255, 0.05)',
    padding: '6px 12px',
    borderRadius: '6px',
    width: 'max-content',
    color: '#ffffff',
  },
};
