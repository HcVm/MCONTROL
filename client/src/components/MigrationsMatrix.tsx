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
  onViewCode: (migrationId: string) => void;
  onCreateMigration?: (description: string, templateType: string) => Promise<void>;
}

export const MigrationsMatrix: React.FC<MigrationsMatrixProps> = ({
  project,
  migrations,
  loading,
  onRefresh,
  onApplyMigration,
  onViewCode,
  onCreateMigration,
}) => {
  const [applying, setApplying] = useState<Record<string, boolean>>({});
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [migrationDesc, setMigrationDesc] = useState('');
  const [templateType, setTemplateType] = useState('blank');
  const [creating, setCreating] = useState(false);

  if (!project) return <div>No target selected</div>;

  const handleApply = async (migrationId: string, envName: string) => {
    const key = `${migrationId}-${envName}`;
    setApplying((prev) => ({ ...prev, [key]: true }));
    try {
      await onApplyMigration(migrationId, envName);
    } finally {
      setApplying((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleCreateMigration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!migrationDesc.trim() || !onCreateMigration) return;
    setCreating(true);
    try {
      await onCreateMigration(migrationDesc, templateType);
      setShowCreateModal(false);
      setMigrationDesc('');
      setTemplateType('blank');
      onRefresh();
    } catch (err) {
      alert('Failed to create migration');
    } finally {
      setCreating(false);
    }
  };

  const envList = Object.keys(project.environments);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Database Matrix</h2>
          <p style={styles.subtitle}>Check and align database schemes across deployment stages</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          {onCreateMigration && (
            <button onClick={() => setShowCreateModal(true)} className="btn btn-secondary">
              + New Migration
            </button>
          )}
          <button onClick={onRefresh} className="btn btn-primary" disabled={loading}>
            {loading ? 'Scanning...' : '🔄 Scan Databases'}
          </button>
        </div>
      </div>

      <div className="glass-panel" style={styles.tableContainer}>
        {migrations.length > 0 ? (
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeaderRow}>
                <th style={styles.th}>Migration ID & Context</th>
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
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <div style={styles.migrationId}>{item.id}</div>
                      <div style={styles.migrationName}>{item.name}</div>
                      <button
                        onClick={() => onViewCode(item.id)}
                        className="btn"
                        style={styles.viewScriptBtn}
                      >
                        👁️ View Script
                      </button>
                    </div>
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
                              {isApplying ? 'Applying...' : 'Retry'}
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

      {showCreateModal && (
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>Create SQL Migration File</h3>
              <button onClick={() => setShowCreateModal(false)} style={styles.closeBtn}>×</button>
            </div>
            
            <form onSubmit={handleCreateMigration} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', color: 'var(--color-smoke)', fontWeight: 500 }}>
                  Migration Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. add_users_table, add_status_column"
                  value={migrationDesc}
                  onChange={(e) => setMigrationDesc(e.target.value)}
                  required
                  style={{
                    background: 'var(--color-void)',
                    border: '1px solid rgba(229, 229, 229, 0.08)',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    color: 'var(--color-bone)',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', color: 'var(--color-smoke)', fontWeight: 500 }}>
                  Starter Template
                </label>
                <select
                  value={templateType}
                  onChange={(e) => setTemplateType(e.target.value)}
                  style={{
                    background: 'var(--color-void)',
                    border: '1px solid rgba(229, 229, 229, 0.08)',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    color: 'var(--color-bone)',
                    fontSize: '14px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="blank">Blank Migration Script</option>
                  <option value="create_table">Create Table Boilerplate</option>
                  <option value="add_column">Add Column (ALTER TABLE) Boilerplate</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-secondary"
                  style={{ borderRadius: 'var(--radius-pill)', padding: '8px 16px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ borderRadius: 'var(--radius-pill)', padding: '8px 16px' }}
                  disabled={creating}
                >
                  {creating ? 'Creating...' : 'Create Migration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
  tableContainer: {
    overflowX: 'auto',
    borderRadius: 'var(--radius-cards)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  tableHeaderRow: {
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    background: 'rgba(255, 255, 255, 0.01)',
  },
  th: {
    padding: '16px 24px',
    fontSize: '13px',
    fontWeight: 500,
    textTransform: 'uppercase',
    color: 'var(--color-smoke)',
    letterSpacing: '0.35px',
  },
  tr: {
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    transition: 'var(--transition-smooth)',
  },
  td: {
    padding: '20px 24px',
    verticalAlign: 'middle',
  },
  migrationId: {
    fontFamily: 'var(--font-geist)',
    fontSize: '13px',
    color: 'var(--color-smoke)',
    marginBottom: '4px',
  },
  migrationName: {
    fontSize: '15px',
    fontWeight: 500,
    color: 'var(--color-bone)',
  },
  viewScriptBtn: {
    alignSelf: 'flex-start',
    marginTop: '8px',
    height: '24px',
    padding: '0 8px',
    fontSize: '12px',
    background: 'transparent',
    border: '1px solid rgba(229, 229, 229, 0.1)',
  },
  typeLabel: {
    fontFamily: 'var(--font-geist)',
    fontSize: '13px',
    background: 'rgba(255, 255, 255, 0.04)',
    padding: '2px 8px',
    borderRadius: '6px',
    color: 'var(--color-smoke)',
  },
  actionBtn: {
    height: '32px',
    padding: '0 16px',
    fontSize: '14px',
  },
  timestamp: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    marginTop: '4px',
  },
  empty: {
    textAlign: 'center',
    padding: '40px',
    color: 'var(--color-smoke)',
    fontSize: '15px',
  },
  code: {
    display: 'block',
    margin: '12px auto 0',
    fontFamily: 'var(--font-geist)',
    fontSize: '13px',
    background: 'rgba(255, 255, 255, 0.03)',
    padding: '6px 12px',
    borderRadius: '8px',
    width: 'max-content',
    color: 'var(--color-bone)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    background: 'rgba(10, 10, 10, 0.6)',
    backdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  modalContent: {
    width: '90%',
    maxWidth: '500px',
    display: 'flex',
    flexDirection: 'column',
    padding: '24px',
    background: 'rgba(29, 29, 29, 0.95)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-cards)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    paddingBottom: '12px',
    marginBottom: '16px',
  },
  modalTitle: {
    fontSize: '18px',
    fontWeight: 500,
    fontFamily: 'var(--font-geist)',
    color: 'var(--color-paper)',
  },
  closeBtn: {
    background: 'transparent',
    border: 'none',
    color: 'var(--color-smoke)',
    fontSize: '2rem',
    cursor: 'pointer',
    lineHeight: '1',
  },
};
