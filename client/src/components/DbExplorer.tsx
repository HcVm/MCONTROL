import { tr } from '../language';
import { Table2, Pencil, Trash2 } from 'lucide-react';
import React, { useState, useEffect } from 'react';

interface DbExplorerProps {
  projectIndex: number;
  project: any;
}

export const DbExplorer: React.FC<DbExplorerProps> = ({ projectIndex, project }) => {
  const envList = Object.keys(project?.environments || {});
  const [selectedEnv, setSelectedEnv] = useState<string>(envList[0] || 'local');
  return (
    <div className="overview tools">
      <header className="overview-title">
        <div>
          <div className="project-line">{project.projectName}</div>
          <h1>{tr("DB Explorer")}</h1>
        </div>
        <select aria-label={tr("Environment")} value={selectedEnv} onChange={(e) => setSelectedEnv(e.target.value)}>
          {envList.map((env) => (
            <option key={env} value={env}>
              {tr(env)}
            </option>
          ))}
        </select>
      </header>
      {envList.length ? (
        <Database
          key={selectedEnv}
          projectIndex={projectIndex}
          selectedEnv={selectedEnv}
          driver={project.environments[selectedEnv]?.db?.type}
        />
      ) : (
        <p>{tr("Configure a database environment in Settings.")}</p>
      )}
    </div>
  );
};

function Database({
  projectIndex,
  selectedEnv,
  driver,
}: {
  projectIndex: number;
  selectedEnv: string;
  driver: string;
}) {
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
  const [tableSearch, setTableSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState({ column: '', asc: true });
  const [writing, setWriting] = useState(false);
  const [preview, setPreview] = useState(false);
  const [revision, reload] = useState(0);
  const base = 'http://localhost:5000/api/projects/' + projectIndex + '/db/';
  const demo = import.meta.env.VITE_DEMO === '1';
  const writable = !writing && !demo && preview && !executing && columns.length > 0;
  const visibleTables = tables.filter((t) => t.toLowerCase().includes(tableSearch.toLowerCase()));
  const visibleRows = rows.filter(
    (row) => !filter || JSON.stringify(Object.values(row)).toLowerCase().includes(filter.toLowerCase()),
  );
  if (sort.column)
    visibleRows.sort(
      (a, b) =>
        String(a[sort.column] ?? '').localeCompare(String(b[sort.column] ?? ''), undefined, {
          numeric: true,
        }) * (sort.asc ? 1 : -1),
    );

  const tableQuery = (name: string) => {
    if (driver === 'mongodb') return 'find ' + name;
    const quote = driver === 'mysql' ? String.fromCharCode(96) : '"';
    return 'SELECT * FROM ' + quote + name.replaceAll(quote, quote + quote) + quote + ' LIMIT 100';
  };
  async function query(sql: string, isPreview: boolean, signal?: AbortSignal) {
    setExecuting(true);
    setErrorMsg('');
    setFilter('');
    setSort({ column: '', asc: true });
    setPreview(false);
    setColumns([]);
    setRows([]);
    try {
      const res = await fetch(base + 'query/' + selectedEnv, {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql }),
      });
      const data = await res.json();
      if (signal?.aborted) return;
      if (!res.ok) throw new Error(data.error || tr('Query failed.'));
      setColumns(data.columns || []);
      setRows(data.rows || []);
      setPreview(isPreview);
    } catch (e) {
      if (!signal?.aborted) setErrorMsg(e instanceof Error ? e.message : tr('Query failed.'));
    } finally {
      if (!signal?.aborted) setExecuting(false);
    }
  }
  function executeSelectTable(name: string, signal?: AbortSignal) {
    setSelectedTable(name);
    const sql = tableQuery(name);
    setSqlQuery(sql);
    return query(sql, true, signal);
  }
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const schema = activeSubTab === 'erd';
      setLoadingTables(true);
      setLoadingSchema(true);
      setErrorMsg('');
      try {
        const res = await fetch(base + (schema ? 'schema/' : 'tables/') + selectedEnv, { signal });
        const data = await res.json();
        if (signal.aborted) return;
        if (!res.ok) throw new Error(data.error || tr('Could not connect.'));
        if (schema) setSchemaSummary(data.tables || []);
        else {
          setTables(data);
          if (data.length && !selectedTable) await executeSelectTable(data[0], signal);
        }
      } catch (e) {
        if (!signal.aborted) setErrorMsg(e instanceof Error ? e.message : tr('Database unavailable.'));
      } finally {
        if (!signal.aborted) {
          setLoadingTables(false);
          setLoadingSchema(false);
        }
      }
    }
    load();
    return () => controller.abort();
  }, [base, selectedEnv, activeSubTab, revision]);

  const getKeyField = () => {
    if (columns.includes('_id')) return '_id';
    if (columns.includes('id')) return 'id';
    return '';
  };

  const handleStartEditRow = (row: any) => {
    setEditingRow(row);
    const formVals = columns.reduce(
      (acc, col) => ({
        ...acc,
        [col]: row[col] !== null && row[col] !== undefined ? String(row[col]) : '',
      }),
      {},
    );
    setFormData(formVals);
    setShowEditModal(true);
  };

  const handleSaveNewRow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setWriting(true);
      const parsedData = { ...formData };

      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/insert/${selectedEnv}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: selectedTable, data: parsedData }),
      });
      const result = await res.json();
      if (res.ok) {
        setShowAddModal(false);
        await executeSelectTable(selectedTable);
      } else {
        setErrorMsg(result.error || tr('Failed to insert row.'));
      }
    } catch (err) {
      setErrorMsg(tr('Error saving new record.'));
    } finally {
      setWriting(false);
    }
  };

  const handleSaveEditRow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const keyCol = getKeyField();
    if (!keyCol) {
      setErrorMsg(tr('No key field identified to perform update.'));
      return;
    }

    try {
      setWriting(true);
      const parsedData = { ...formData };
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/update/${selectedEnv}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: selectedTable,
          keys: { [keyCol]: editingRow[keyCol] },
          data: parsedData,
        }),
      });
      const result = await res.json();
      if (res.ok) {
        setShowEditModal(false);
        setEditingRow(null);
        await executeSelectTable(selectedTable);
      } else {
        setErrorMsg(result.error || tr('Failed to update row.'));
      }
    } catch (err) {
      setErrorMsg(tr('Error updating record.'));
    } finally {
      setWriting(false);
    }
  };

  const handleDeleteRow = async (row: any) => {
    const keyCol = getKeyField();
    if (!keyCol) {
      alert(tr('Cannot delete: no key column identified.'));
      return;
    }
    if (!confirm(tr('Delete ') + selectedTable + tr(' row ') + row[keyCol] + tr(' in ') + tr(selectedEnv) + '?')) return;
    setWriting(true);

    setErrorMsg('');
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/db/delete/${selectedEnv}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: selectedTable,
          keys: { [keyCol]: row[keyCol] },
        }),
      });
      const result = await res.json();
      if (res.ok) {
        await executeSelectTable(selectedTable);
      } else {
        setErrorMsg(result.error || tr('Failed to delete row.'));
      }
    } catch (err) {
      setErrorMsg(tr('Error deleting record.'));
    } finally {
      setWriting(false);
    }
  };

  return (
    <div>
      <nav className="tool-tabs" aria-label={tr("Database views")}>
        <button
          disabled={writing || executing}
          aria-pressed={activeSubTab === 'console'}
          onClick={() => setActiveSubTab('console')}
        >
          {tr("Query console")}
        </button>
        <button
          disabled={writing || executing}
          aria-pressed={activeSubTab === 'erd'}
          onClick={() => setActiveSubTab('erd')}
        >
          {tr("Schema")}
        </button>
      </nav>
      {errorMsg && (
        <p role="alert">
          {tr(errorMsg)}{' '}
          <button className="btn btn-secondary" onClick={() => reload((v) => v + 1)}>
            {tr("Reload tables")}
          </button>
        </p>
      )}
      {activeSubTab === 'console' ? (
        <div className="data-grid">
          <div className="tool-panel table-picker">
            <input
              type="search"
              aria-label={tr("Find tables")}
              placeholder={tr("Find tables")}
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
            />
            {visibleTables.map((t) => (
              <button
                key={t}
                disabled={writing || executing || loadingTables}
                aria-pressed={selectedTable === t && preview}
                onClick={() => executeSelectTable(t)}
              >
                <Table2 />
                {t}
              </button>
            ))}
            {!visibleTables.length && <p>{loadingTables ? tr('Loading…') : tr('No matching tables.')}</p>}
          </div>
          <div>
            <form
              className="tool-panel"
              onSubmit={(e) => {
                e.preventDefault();
                if (!executing && sqlQuery.trim()) query(sqlQuery, sqlQuery === tableQuery(selectedTable));
              }}
            >
              <textarea
                rows={4}
                aria-label={tr("Query")}
                spellCheck={false}
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <div className="tool-row" style={{ paddingInline: 14 }}>
                <span>
                  {demo ? tr('Read-only demo · SELECT * FROM table LIMIT n') : driver + tr(' · Ctrl + Enter')}
                </span>
                <button
                  className="btn btn-primary"
                  disabled={writing || loadingTables || executing || !sqlQuery.trim()}
                >
                  {executing ? tr('Running…') : tr('Run query')}
                </button>
              </div>
            </form>
            <div className="glass-panel" style={{ ...styles.resultsPanel, marginTop: 16 }}>
              <div className="tool-row" style={{ paddingInline: 0 }}>
                <strong>
                  {visibleRows.length} / {rows.length} {tr("rows")}
                </strong>
                <input
                  type="search"
                  aria-label={tr("Filter rows")}
                  placeholder={tr("Filter rows")}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                {writable && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setFormData(Object.fromEntries(columns.map((c) => [c, ''])));
                      setShowAddModal(true);
                    }}
                  >
                    {tr("Add row")}
                  </button>
                )}
              </div>
              <div style={{ ...styles.gridContainer, maxHeight: '48dvh' }}>
                {visibleRows.length > 0 ? (
                  <table style={styles.gridTable}>
                    <thead>
                      <tr style={styles.gridHeaderRow}>
                        {columns.map((col) => (
                          <th
                            key={col}
                            style={styles.gridTh}
                            aria-sort={sort.column === col ? (sort.asc ? 'ascending' : 'descending') : 'none'}
                          >
                            <button
                              className="sort-col"
                              onClick={() => setSort({ column: col, asc: sort.column !== col || !sort.asc })}
                            >
                              {col} {sort.column === col ? (sort.asc ? '↑' : '↓') : '↕'}
                            </button>
                          </th>
                        ))}
                        {writable && getKeyField() && (
                          <th style={{ ...styles.gridTh, textAlign: 'right' }}>{tr("Actions")}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row, idx) => (
                        <tr key={idx} style={styles.gridRow}>
                          {columns.map((col) => (
                            <td key={col} style={styles.gridTd}>
                              {row[col] !== null && typeof row[col] === 'object'
                                ? JSON.stringify(row[col])
                                : String(row[col] ?? '')}
                            </td>
                          ))}
                          {writable && getKeyField() && row[getKeyField()] != null && (
                            <td style={{ ...styles.gridTd, textAlign: 'right' }}>
                              <button
                                onClick={() => handleStartEditRow(row)}
                                style={styles.actionBtn}
                                title={tr("Edit Row")}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                onClick={() => handleDeleteRow(row)}
                                style={{ ...styles.actionBtn, marginLeft: '8px' }}
                                title={tr("Delete Row")}
                              >
                                <Trash2 size={15} />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={styles.emptyGrid}>
                    {executing ? tr('Loading rows…') : filter ? tr('No matching rows.') : tr('No records returned.')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel" style={styles.erdContainer}>
          {loadingSchema ? (
            <div style={styles.loadingText}>{tr("Fetching database schema relationships...")}</div>
          ) : schemaSummary.length > 0 ? (
            <div style={styles.erdGrid}>
              {schemaSummary.map((t) => {
                // Infer relations
                const relationships = t.columns
                  ? t.columns
                      .filter((c: string) => {
                        const lower = c.toLowerCase();
                        return (
                          (lower.endsWith('_id') || lower.endsWith('id')) && lower !== 'id' && lower !== '_id'
                        );
                      })
                      .map((c: string) => {
                        const clean = c.replace(/_id$/i, '').replace(/id$/i, '').toLowerCase();
                        const matchedTable = schemaSummary.find(
                          (st) =>
                            st.name.toLowerCase() === clean ||
                            st.name.toLowerCase() === clean + 's' ||
                            st.name.toLowerCase() === clean + 'es',
                        );
                        return { column: c, targetTable: matchedTable?.name };
                      })
                      .filter((r: any) => r.targetTable)
                  : [];

                return (
                  <div key={t.name} style={styles.erdCard}>
                    <div style={styles.erdCardHeader}>
                      <span style={styles.erdTableName}>
                        <Table2 size={14} /> {t.name}
                      </span>
                      {t.rows !== undefined && <span style={styles.erdRowCount}>{t.rows} {tr("records")}</span>}
                    </div>
                    <div style={styles.erdColumnsList}>
                      {t.columns &&
                        t.columns.map((c: string) => {
                          const isPk = c.toLowerCase() === 'id' || c.toLowerCase() === '_id';
                          const rel = relationships.find((r: any) => r.column === c);
                          return (
                            <div key={c} style={styles.erdColumnRow}>
                              <span
                                style={{
                                  ...styles.erdColumnName,
                                  color: isPk ? '#38bdf8' : 'var(--color-bone)',
                                  fontWeight: isPk ? 600 : 400,
                                }}
                              >
                                {isPk ? '🔑 ' : '• '}
                                {c}
                              </span>
                              {rel && (
                                <span
                                  style={styles.erdRelationBadge}
                                  title={`${tr("Implied relationship to ")}${rel.targetTable}`}
                                >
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
            <div style={styles.noTables}>{tr("No database tables detected in this environment schema.")}</div>
          )}
        </div>
      )}

      {/* Add Row Modal */}
      {showAddModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            {errorMsg && <p role="alert">{tr(errorMsg)}</p>}
            <h3 style={styles.modalTitle}>{tr("Add New Row to")} {selectedTable}</h3>
            <form onSubmit={handleSaveNewRow}>
              {columns.map((col) => {
                const isKey = col === 'id' || col === '_id';
                return (
                  <div key={col} style={styles.formGroup}>
                    <label style={styles.formLabel}>
                      {col} {isKey ? tr('(Key - Leave empty if auto-generated)') : ''}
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
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  {tr("Cancel")}
                </button>
                <button type="submit" disabled={writing} className="btn btn-primary">
                  {tr("Save Row")}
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
            {errorMsg && <p role="alert">{tr(errorMsg)}</p>}
            <h3 style={styles.modalTitle}>{tr("Edit Row in")} {selectedTable}</h3>
            <form onSubmit={handleSaveEditRow}>
              {columns.map((col) => {
                const isKey = col === 'id' || col === '_id' || col === getKeyField();
                return (
                  <div key={col} style={styles.formGroup}>
                    <label style={styles.formLabel}>
                      {col} {isKey ? tr('(Primary Key - Read only)') : ''}
                    </label>
                    <input
                      type="text"
                      disabled={isKey}
                      value={formData[col] || ''}
                      onChange={(e) => setFormData({ ...formData, [col]: e.target.value })}
                      style={{
                        ...styles.formInput,
                        ...(isKey ? { opacity: 0.6, cursor: 'not-allowed' } : {}),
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
                  {tr("Cancel")}
                </button>
                <button type="submit" disabled={writing} className="btn btn-primary">
                  {tr("Update Row")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  loadingText: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    marginTop: '12px',
    fontStyle: 'italic',
  },
  noTables: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    marginTop: '12px',
    fontStyle: 'italic',
  },
  resultsPanel: {
    flexGrow: 1,
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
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
