import React, { useState, useEffect } from 'react';

interface DbExplorerProps {
  projectIndex: number;
  project: any;
}

export const DbExplorer: React.FC<DbExplorerProps> = ({ projectIndex, project }) => {
  const envList = Object.keys(project?.environments || {});
  const [selectedEnv, setSelectedEnv] = useState<string>(envList[0] || 'local');
  const [activeSubTab, setActiveSubTab] = useState<'console' | 'erd'>('console');
  
  // Console States
  const [tables, setTables] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [sqlQuery, setSqlQuery] = useState<string>('');
  const [executing, setExecuting] = useState(false);
  const [loadingTables, setLoadingTables] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // ERD States
  const [schemaSummary, setSchemaSummary] = useState<any[]>([]);
  const [loadingSchema, setLoadingSchema] = useState(false);

  // CRUD States
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingRow, setEditingRow] = useState<any>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});

  const fetchTables = async () => {
    setLoadingTables(true);
    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/tables/${selectedEnv}`);
      if (res.ok) {
        const data = await res.json();
        setTables(data);
        if (data.length > 0) {
          setSelectedTable(data[0]);
        } else {
          setSelectedTable('');
          setColumns([]);
          setRows([]);
        }
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to connect to environment database.');
      }
    } catch (err) {
      setErrorMsg('Failed to reach backend driver service.');
    } finally {
      setLoadingTables(false);
    }
  };

  const fetchSchema = async () => {
    setLoadingSchema(true);
    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/schema/${selectedEnv}`);
      if (res.ok) {
        const data = await res.json();
        setSchemaSummary(data.tables || []);
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to fetch schema summary.');
      }
    } catch {
      setErrorMsg('Failed to reach backend schema service.');
    } finally {
      setLoadingSchema(false);
    }
  };

  useEffect(() => {
    fetchTables();
  }, [projectIndex, selectedEnv]);

  useEffect(() => {
    if (activeSubTab === 'erd') {
      fetchSchema();
    }
  }, [projectIndex, selectedEnv, activeSubTab]);

  const executeSelectTable = async (tableName: string) => {
    if (!tableName) return;
    setExecuting(true);
    setErrorMsg('');
    const queryStr = project.environments[selectedEnv].db.type === 'mongodb' 
      ? `find ${tableName}`
      : `SELECT * FROM "${tableName}" LIMIT 100`;

    setSqlQuery(queryStr);
    
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/query/${selectedEnv}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: queryStr })
      });
      const data = await res.json();
      if (res.ok) {
        setColumns(data.columns || []);
        setRows(data.rows || []);
      } else {
        setErrorMsg(data.error || 'Failed to execute query.');
      }
    } catch (err) {
      setErrorMsg('Network error executing query.');
    } finally {
      setExecuting(false);
    }
  };

  useEffect(() => {
    if (selectedTable && activeSubTab === 'console') {
      executeSelectTable(selectedTable);
    }
  }, [selectedTable, activeSubTab]);

  const handleCustomQuerySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sqlQuery.trim()) return;
    setExecuting(true);
    setErrorMsg('');
    
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/query/${selectedEnv}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: sqlQuery })
      });
      const data = await res.json();
      if (res.ok) {
        setColumns(data.columns || []);
        setRows(data.rows || []);
      } else {
        setErrorMsg(data.error || 'Failed to execute custom query.');
      }
    } catch (err) {
      setErrorMsg('Network error executing custom query.');
    } finally {
      setExecuting(false);
    }
  };

  const getKeyField = () => {
    if (columns.includes('_id')) return '_id';
    if (columns.includes('id')) return 'id';
    return columns[0] || '';
  };

  const handleStartEditRow = (row: any) => {
    setEditingRow(row);
    const formVals = columns.reduce((acc, col) => ({
      ...acc,
      [col]: row[col] !== null && row[col] !== undefined ? String(row[col]) : ''
    }), {});
    setFormData(formVals);
    setShowEditModal(true);
  };

  const handleSaveNewRow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const parsedData = { ...formData };
      
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/insert/${selectedEnv}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: selectedTable, data: parsedData })
      });
      const result = await res.json();
      if (res.ok) {
        setShowAddModal(false);
        executeSelectTable(selectedTable);
      } else {
        setErrorMsg(result.error || 'Failed to insert row.');
      }
    } catch (err) {
      setErrorMsg('Error saving new record.');
    }
  };

  const handleSaveEditRow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const keyCol = getKeyField();
    if (!keyCol) {
      setErrorMsg('No key field identified to perform update.');
      return;
    }

    try {
      const parsedData = { ...formData };
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/update/${selectedEnv}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: selectedTable,
          keys: { [keyCol]: editingRow[keyCol] },
          data: parsedData
        })
      });
      const result = await res.json();
      if (res.ok) {
        setShowEditModal(false);
        setEditingRow(null);
        executeSelectTable(selectedTable);
      } else {
        setErrorMsg(result.error || 'Failed to update row.');
      }
    } catch (err) {
      setErrorMsg('Error updating record.');
    }
  };

  const handleDeleteRow = async (row: any) => {
    const keyCol = getKeyField();
    if (!keyCol) {
      alert('Cannot delete: no key column identified.');
      return;
    }
    if (!confirm('Are you sure you want to delete this row?')) return;

    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/delete/${selectedEnv}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: selectedTable,
          keys: { [keyCol]: row[keyCol] }
        })
      });
      const result = await res.json();
      if (res.ok) {
        executeSelectTable(selectedTable);
      } else {
        setErrorMsg(result.error || 'Failed to delete row.');
      }
    } catch (err) {
      setErrorMsg('Error deleting record.');
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Database Explorer HUD</h2>
          <p style={styles.subtitle}>Audit tables, inspect database records, and visualize schema entity relationships</p>
        </div>
        <div style={styles.envSelectorGroup}>
          <span style={styles.envLabel}>Target Env:</span>
          <select 
            value={selectedEnv}
            onChange={(e) => setSelectedEnv(e.target.value)}
            style={styles.envSelect}
          >
            {envList.map(env => (
              <option key={env} value={env}>{env.toUpperCase()}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Sub tabs navigation */}
      <div style={styles.tabBar}>
        <button
          onClick={() => setActiveSubTab('console')}
          style={{
            ...styles.tabItem,
            ...(activeSubTab === 'console' ? styles.tabItemActive : {})
          }}
        >
          🎛️ Query Console
        </button>
        <button
          onClick={() => setActiveSubTab('erd')}
          style={{
            ...styles.tabItem,
            ...(activeSubTab === 'erd' ? styles.tabItemActive : {})
          }}
        >
          📊 Schema ERD Visualizer
        </button>
      </div>

      {errorMsg && activeSubTab === 'erd' && (
        <div className="glass-panel" style={styles.errorBanner}>
          ⚠️ {errorMsg}
        </div>
      )}

      {activeSubTab === 'console' ? (
        <div style={styles.layout}>
          {/* Sidebar: Tables List */}
          <div className="glass-panel" style={styles.tablesPanel}>
            <h3 style={styles.sectionTitle}>TABLES / COLLECTIONS</h3>
            {loadingTables ? (
              <div style={styles.loadingText}>Scanning tables...</div>
            ) : tables.length > 0 ? (
              <div style={styles.tablesList}>
                {tables.map(t => (
                  <button
                    key={t}
                    onClick={() => setSelectedTable(t)}
                    style={{
                      ...styles.tableItem,
                      ...(selectedTable === t ? styles.tableItemActive : {})
                    }}
                  >
                    📊 {t}
                  </button>
                ))}
              </div>
            ) : (
              <div style={styles.noTables}>No tables found or failed to load.</div>
            )}
          </div>

          {/* Console Workspace: Custom SQL and Table View */}
          <div style={styles.workspace}>
            {/* Query Console Form */}
            <div className="glass-panel" style={styles.consoleCard}>
              <h4 style={styles.consoleTitle}>Interactive SQL Console</h4>
              <form onSubmit={handleCustomQuerySubmit} style={styles.queryForm}>
                <textarea
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                  placeholder="SELECT * FROM table_name LIMIT 10;"
                  style={styles.queryTextarea}
                  rows={3}
                />
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={executing || !sqlQuery.trim()}
                  style={styles.runBtn}
                >
                  {executing ? 'Executing...' : '⚡ Run Query'}
                </button>
              </form>
            </div>

            {/* Results grid */}
            {errorMsg && (
              <div className="glass-panel" style={styles.errorBanner}>
                ⚠️ {errorMsg}
              </div>
            )}
            
            <div className="glass-panel" style={styles.resultsPanel}>
              <div style={styles.resultsHeader}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={styles.resultsTitle}>Query Output Preview ({rows.length} rows)</span>
                  {selectedTable && (
                    <button 
                      onClick={() => {
                        const emptyForm = columns.reduce((acc, col) => ({ ...acc, [col]: '' }), {});
                        setFormData(emptyForm);
                        setShowAddModal(true);
                      }}
                      className="btn btn-secondary"
                      style={{ padding: '6px 14px', fontSize: '13px' }}
                    >
                      + Add Row
                    </button>
                  )}
                </div>
              </div>
              <div style={styles.gridContainer}>
                {rows.length > 0 ? (
                  <table style={styles.gridTable}>
                    <thead>
                      <tr style={styles.gridHeaderRow}>
                        {columns.map(col => (
                          <th key={col} style={styles.gridTh}>{col}</th>
                        ))}
                        <th style={{ ...styles.gridTh, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, idx) => (
                        <tr key={idx} style={styles.gridRow}>
                          {columns.map(col => (
                            <td key={col} style={styles.gridTd}>
                              {row[col] !== null && typeof row[col] === 'object' 
                                ? JSON.stringify(row[col]) 
                                : String(row[col] ?? '')}
                            </td>
                          ))}
                          <td style={{ ...styles.gridTd, textAlign: 'right' }}>
                            <button 
                              onClick={() => handleStartEditRow(row)} 
                              style={styles.actionBtn}
                              title="Edit Row"
                            >
                              ✏️
                            </button>
                            <button 
                              onClick={() => handleDeleteRow(row)} 
                              style={{ ...styles.actionBtn, marginLeft: '8px' }}
                              title="Delete Row"
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={styles.emptyGrid}>
                    Empty result set. No records returned.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel" style={styles.erdContainer}>
          {loadingSchema ? (
            <div style={styles.loadingText}>Fetching database schema relationships...</div>
          ) : schemaSummary.length > 0 ? (
            <div style={styles.erdGrid}>
              {schemaSummary.map(t => {
                // Infer relations
                const relationships = t.columns ? t.columns.filter((c: string) => {
                  const lower = c.toLowerCase();
                  return (lower.endsWith('_id') || lower.endsWith('id')) && lower !== 'id' && lower !== '_id';
                }).map((c: string) => {
                  const clean = c.replace(/_id$/i, '').replace(/id$/i, '').toLowerCase();
                  const matchedTable = schemaSummary.find(st => st.name.toLowerCase() === clean || st.name.toLowerCase() === clean + 's' || st.name.toLowerCase() === clean + 'es');
                  return { column: c, targetTable: matchedTable?.name };
                }).filter((r: any) => r.targetTable) : [];

                return (
                  <div key={t.name} style={styles.erdCard}>
                    <div style={styles.erdCardHeader}>
                      <span style={styles.erdTableName}>📊 {t.name}</span>
                      {t.rows !== undefined && <span style={styles.erdRowCount}>{t.rows} records</span>}
                    </div>
                    <div style={styles.erdColumnsList}>
                      {t.columns && t.columns.map((c: string) => {
                        const isPk = c.toLowerCase() === 'id' || c.toLowerCase() === '_id';
                        const rel = relationships.find((r: any) => r.column === c);
                        return (
                          <div key={c} style={styles.erdColumnRow}>
                            <span style={{
                              ...styles.erdColumnName,
                              color: isPk ? '#38bdf8' : 'var(--color-bone)',
                              fontWeight: isPk ? 600 : 400
                            }}>
                              {isPk ? '🔑 ' : '• '}{c}
                            </span>
                            {rel && (
                              <span style={styles.erdRelationBadge} title={`Implied relationship to ${rel.targetTable}`}>
                                🔗 {rel.targetTable}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={styles.noTables}>No database tables detected in this environment schema.</div>
          )}
        </div>
      )}

      {/* Add Row Modal */}
      {showAddModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <h3 style={styles.modalTitle}>Add New Row to {selectedTable}</h3>
            <form onSubmit={handleSaveNewRow}>
              {columns.map(col => {
                const isKey = col === 'id' || col === '_id';
                return (
                  <div key={col} style={styles.formGroup}>
                    <label style={styles.formLabel}>
                      {col} {isKey ? '(Key - Leave empty if auto-generated)' : ''}
                    </label>
                    <input
                      type="text"
                      value={formData[col] || ''}
                      onChange={(e) => setFormData({ ...formData, [col]: e.target.value })}
                      style={styles.formInput}
                    />
                  </div>
                );
              })}
              <div style={styles.modalActions}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Row
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Row Modal */}
      {showEditModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <h3 style={styles.modalTitle}>Edit Row in {selectedTable}</h3>
            <form onSubmit={handleSaveEditRow}>
              {columns.map(col => {
                const isKey = col === 'id' || col === '_id' || col === getKeyField();
                return (
                  <div key={col} style={styles.formGroup}>
                    <label style={styles.formLabel}>
                      {col} {isKey ? '(Primary Key - Read only)' : ''}
                    </label>
                    <input
                      type="text"
                      disabled={isKey}
                      value={formData[col] || ''}
                      onChange={(e) => setFormData({ ...formData, [col]: e.target.value })}
                      style={{
                        ...styles.formInput,
                        ...(isKey ? { opacity: 0.6, cursor: 'not-allowed' } : {})
                      }}
                    />
                  </div>
                );
              })}
              <div style={styles.modalActions}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingRow(null);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Update Row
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
    padding: '24px',
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px',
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
  tabBar: {
    display: 'flex',
    gap: '12px',
    marginBottom: '20px',
    borderBottom: '1px solid rgba(229, 229, 229, 0.08)',
    paddingBottom: '8px',
  },
  tabItem: {
    background: 'transparent',
    border: 'none',
    color: 'var(--color-mist)',
    padding: '8px 16px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
    transition: 'color 0.2s',
  },
  tabItemActive: {
    color: 'var(--color-paper)',
    borderBottom: '2px solid var(--color-paper)',
  },
  envSelectorGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  envLabel: {
    fontSize: '14px',
    color: 'var(--color-smoke)',
    fontWeight: 500,
  },
  envSelect: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-pill)',
    color: 'var(--color-bone)',
    padding: '6px 16px',
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
    fontFamily: 'var(--font-dm-sans)',
  },
  layout: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, 260px minmax(0, 1fr))',
    gap: '24px',
    height: 'var(--tool-height, calc(100vh - 180px))',
  },
  tablesPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  },
  sectionTitle: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    fontWeight: 700,
    letterSpacing: '0.5px',
    margin: '0 0 16px 0',
    textTransform: 'uppercase',
  },
  loadingText: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    marginTop: '12px',
    fontStyle: 'italic',
  },
  tablesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  tableItem: {
    textAlign: 'left',
    background: 'transparent',
    border: '1px solid transparent',
    color: 'var(--color-mist)',
    padding: '10px 12px',
    borderRadius: '10px',
    fontSize: '14px',
    fontFamily: 'var(--font-dm-sans)',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  tableItemActive: {
    background: 'rgba(255,255,255,0.05)',
    color: 'var(--color-paper)',
    borderColor: 'rgba(229,229,229,0.08)',
  },
  noTables: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    marginTop: '12px',
    fontStyle: 'italic',
  },
  workspace: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
    overflow: 'hidden',
  },
  consoleCard: {
    padding: '20px',
  },
  consoleTitle: {
    fontSize: '14px',
    fontWeight: 500,
    color: 'var(--color-paper)',
    margin: '0 0 12px 0',
    fontFamily: 'var(--font-geist)',
  },
  queryForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    alignItems: 'flex-end',
  },
  queryTextarea: {
    width: '97%',
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '10px',
    padding: '12px',
    color: 'var(--color-bone)',
    fontSize: '14px',
    fontFamily: 'var(--font-geist)',
    outline: 'none',
    resize: 'vertical',
  },
  runBtn: {
    padding: '8px 20px',
    fontSize: '13px',
    borderRadius: 'var(--radius-pill)',
  },
  errorBanner: {
    background: 'rgba(239,68,68,0.08)',
    border: '1px solid rgba(239,68,68,0.2)',
    padding: '16px',
    borderRadius: '12px',
    color: '#f87171',
    fontSize: '14px',
    marginBottom: '16px',
  },
  resultsPanel: {
    flexGrow: 1,
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  resultsHeader: {
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    paddingBottom: '10px',
    marginBottom: '12px',
  },
  resultsTitle: {
    fontSize: '14px',
    fontWeight: 500,
    color: 'var(--color-mist)',
  },
  gridContainer: {
    flexGrow: 1,
    overflow: 'auto',
  },
  gridTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
  },
  gridHeaderRow: {
    borderBottom: '1px solid rgba(229,229,229,0.08)',
    background: 'rgba(255,255,255,0.01)',
  },
  gridTh: {
    padding: '10px 14px',
    color: 'var(--color-smoke)',
    fontWeight: 600,
    textAlign: 'left',
  },
  gridRow: {
    borderBottom: '1px solid rgba(229,229,229,0.04)',
    transition: 'background 0.2s',
    cursor: 'default',
  },
  gridTd: {
    padding: '10px 14px',
    color: 'var(--color-bone)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: '250px',
  },
  emptyGrid: {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--color-smoke)',
    fontSize: '13px',
    fontStyle: 'italic',
  },
  actionBtn: {
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    fontSize: '13px',
    color: 'var(--color-mist)',
    padding: '2px 6px',
    borderRadius: '4px',
    transition: 'background 0.2s',
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    backdropFilter: 'blur(4px)',
  },
  modalContent: {
    backgroundColor: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.1)',
    borderRadius: '12px',
    padding: '24px',
    width: '450px',
    maxWidth: '90%',
    maxHeight: '80vh',
    overflowY: 'auto',
    fontFamily: 'var(--font-dm-sans)',
  },
  modalTitle: {
    fontSize: '18px',
    fontWeight: 500,
    color: 'var(--color-paper)',
    margin: '0 0 16px 0',
  },
  formGroup: {
    marginBottom: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  formLabel: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontWeight: 500,
  },
  formInput: {
    background: 'rgba(255,255,255,0.02)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '8px',
    color: 'var(--color-bone)',
    padding: '8px 12px',
    fontSize: '14px',
    outline: 'none',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '20px',
  },

  // ERD styling rules
  erdContainer: {
    padding: '24px',
    height: 'calc(100vh - 180px)',
    overflowY: 'auto',
  },
  erdGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: '24px',
    alignItems: 'start',
  },
  erdCard: {
    background: 'rgba(255, 255, 255, 0.02)',
    border: '1px solid rgba(229, 229, 229, 0.06)',
    borderRadius: '12px',
    overflow: 'hidden',
    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
  },
  erdCardHeader: {
    background: 'rgba(255, 255, 255, 0.03)',
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    padding: '12px 16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  erdTableName: {
    fontWeight: 600,
    fontSize: '14px',
    color: 'var(--color-paper)',
  },
  erdRowCount: {
    fontSize: '11px',
    color: 'var(--color-smoke)',
    background: 'rgba(255,255,255,0.05)',
    padding: '2px 8px',
    borderRadius: '999px',
  },
  erdColumnsList: {
    padding: '12px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  erdColumnRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '13px',
  },
  erdColumnName: {
    fontFamily: 'var(--font-geist)',
  },
  erdRelationBadge: {
    background: 'rgba(56, 189, 248, 0.1)',
    border: '1px solid rgba(56, 189, 248, 0.2)',
    color: '#38bdf8',
    fontSize: '10px',
    padding: '2px 6px',
    borderRadius: '4px',
    fontFamily: 'var(--font-geist)',
  },
};
