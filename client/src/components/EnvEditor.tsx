import React, { useState, useEffect } from 'react';

interface EnvFile {
  fileName: string;
  filePath: string;
  variables: Record<string, string>;
}

interface EnvEditorProps {
  projectIndex: number;
}

export const EnvEditor: React.FC<EnvEditorProps> = ({ projectIndex }) => {
  const [envFiles, setEnvFiles] = useState<EnvFile[]>([]);
  const [selectedFileIndex, setSelectedFileIndex] = useState<number>(0);
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // New variable inputs
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');

  // Audit and Sub-tab states
  const [activeSubTab, setActiveSubTab] = useState<'editor' | 'auditor'>('editor');
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditData, setAuditData] = useState<{
    gitignoreExists: boolean;
    gitIgnored: boolean;
    parityMismatches: Array<{ key: string; missingIn: string[] }>;
    securityAlerts: Array<{ key: string; file: string; type: 'warning' | 'critical'; message: string }>;
    profiles: Array<{ fileName: string; keys: string[] }>;
  } | null>(null);

  // Active Security Scan States
  const [scannerData, setScannerData] = useState<{
    score: number;
    grade: string;
    gitIgnored: boolean;
    gitignoreExists: boolean;
    alerts: Array<{ file: string; type: 'critical' | 'warning'; message: string; key?: string }>;
  } | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);

  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});

  const isSensitive = (key: string) => {
    const sensitiveKeyPatterns = ['PASS', 'SECRET', 'KEY', 'TOKEN', 'CREDENTIAL', 'AUTH', 'SSH', 'PRIVATE', 'CERT', 'SIGNATURE'];
    return sensitiveKeyPatterns.some(pat => key.toUpperCase().includes(pat));
  };

  const fetchEnvFiles = async () => {
    setLoading(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env`);
      if (res.ok) {
        const data = await res.json();
        setEnvFiles(data);
        if (data.length > 0) {
          const index = selectedFileIndex < data.length ? selectedFileIndex : 0;
          setSelectedFileIndex(index);
          setVariables(data[index].variables || {});
        } else {
          setVariables({});
        }
      }
    } catch (err) {
      console.error('Failed to fetch env files:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditData = async () => {
    setLoadingAudit(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env/audit`);
      if (res.ok) {
        const data = await res.json();
        setAuditData(data);
      }
    } catch (err) {
      console.error('Failed to fetch audit data:', err);
    } finally {
      setLoadingAudit(false);
    }
  };

  const fetchScannerData = async () => {
    setLoadingScan(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env/scanner`);
      if (res.ok) {
        const data = await res.json();
        setScannerData(data);
      }
    } catch (err) {
      console.error('Failed to run scanner:', err);
    } finally {
      setLoadingScan(false);
    }
  };

  useEffect(() => {
    fetchEnvFiles();
    fetchAuditData();
    fetchScannerData();
  }, [projectIndex]);

  useEffect(() => {
    if (activeSubTab === 'auditor') {
      fetchAuditData();
      fetchScannerData();
    }
  }, [activeSubTab]);

  const handlePropagateKey = async (key: string, targetFile: string) => {
    try {
      const targetProfile = envFiles.find(f => f.fileName === targetFile);
      if (!targetProfile) return;
      
      const updatedVars = { ...targetProfile.variables, [key]: '' };
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: targetFile, variables: updatedVars })
      });
      if (res.ok) {
        alert(`Successfully propagated key ${key} to ${targetFile}!`);
        await fetchEnvFiles();
        await fetchAuditData();
        await fetchScannerData();
      } else {
        alert('Failed to propagate key.');
      }
    } catch {
      alert('Network error propagating key.');
    }
  };

  const handleSelectFile = (index: number) => {
    setSelectedFileIndex(index);
    setVariables(envFiles[index].variables || {});
  };

  const handleValueChange = (key: string, value: string) => {
    setVariables(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleAddVariable = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = newKey.trim().toUpperCase();
    if (!cleanKey) return;
    
    setVariables(prev => ({
      ...prev,
      [cleanKey]: newValue
    }));
    setNewKey('');
    setNewValue('');
  };

  const handleDeleteVariable = (keyToDelete: string) => {
    const updated = { ...variables };
    delete updated[keyToDelete];
    setVariables(updated);
  };

  const handleSave = async () => {
    if (envFiles.length === 0) return;
    setSaving(true);
    const fileName = envFiles[selectedFileIndex].fileName;
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName, variables })
      });
      if (res.ok) {
        alert(`Successfully saved ${fileName}!`);
        fetchEnvFiles();
      } else {
        const data = await res.json();
        alert(`Failed to save env file: ${data.error}`);
      }
    } catch (err) {
      alert('Network error saving env file');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = prompt('Enter the name of the new env file (e.g. .env, .env.local):');
    if (!name || !name.startsWith('.env')) {
      alert('File name must start with .env');
      return;
    }
    
    setSaving(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: name, variables: {} })
      });
      if (res.ok) {
        alert(`Successfully created ${name}!`);
        await fetchEnvFiles();
        const data = await fetch(`http://localhost:5000/api/projects/${projectIndex}/env`).then(r => r.json());
        const createdIdx = data.findIndex((f: EnvFile) => f.fileName === name);
        if (createdIdx !== -1) {
          setSelectedFileIndex(createdIdx);
          setVariables(data[createdIdx].variables || {});
        }
      }
    } catch (err) {
      alert('Error creating env file');
    } finally {
      setSaving(false);
    }
  };

  const filteredKeys = Object.keys(variables).filter(key => 
    key.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getScoreColor = (score: number) => {
    if (score >= 90) return '#10b981'; // Green
    if (score >= 70) return '#fbbf24'; // Yellow/Orange
    return '#f87171'; // Red
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Environment Variables HUD</h2>
          <p style={styles.subtitle}>Audit config profiles, check parity mismatches, and run automated secret scans</p>
        </div>
        <div style={styles.headerActions}>
          <button 
            onClick={handleCreateFile} 
            className="btn btn-secondary" 
            style={styles.actionBtn}
            disabled={saving}
          >
            + Create Profile
          </button>
          <button 
            onClick={handleSave} 
            className="btn btn-primary" 
            style={styles.actionBtn}
            disabled={saving || envFiles.length === 0}
          >
            {saving ? 'Saving...' : '💾 Save Configurations'}
          </button>
        </div>
      </div>

      {/* Sub-tabs navigator */}
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', borderBottom: '1px solid rgba(229, 229, 229, 0.08)', paddingBottom: '12px' }}>
        <button
          onClick={() => setActiveSubTab('editor')}
          style={{
            background: 'transparent',
            border: 'none',
            color: activeSubTab === 'editor' ? 'var(--color-paper)' : 'var(--color-smoke)',
            fontSize: '14px',
            fontWeight: activeSubTab === 'editor' ? 600 : 400,
            cursor: 'pointer',
            paddingBottom: '8px',
            borderBottom: activeSubTab === 'editor' ? '2px solid var(--color-paper)' : '2px solid transparent'
          }}
        >
          📝 Key-Value Editor
        </button>
        <button
          onClick={() => setActiveSubTab('auditor')}
          style={{
            background: 'transparent',
            border: 'none',
            color: activeSubTab === 'auditor' ? 'var(--color-paper)' : 'var(--color-smoke)',
            fontSize: '14px',
            fontWeight: activeSubTab === 'auditor' ? 600 : 400,
            cursor: 'pointer',
            paddingBottom: '8px',
            borderBottom: activeSubTab === 'auditor' ? '2px solid var(--color-paper)' : '2px solid transparent'
          }}
        >
          🛡️ Security & Parity Auditor
        </button>
      </div>

      {loading ? (
        <div style={styles.loading}>Loading environment variables...</div>
      ) : (
        <>
          {activeSubTab === 'editor' && (
            <div style={styles.layout}>
              {/* Sidebar / Profile Selector */}
              <div className="glass-panel" style={styles.profileSelector}>
                <h3 style={styles.sectionTitle}>ENV PROFILES</h3>
                {envFiles.length > 0 ? (
                  <div style={styles.profileList}>
                    {envFiles.map((file, idx) => (
                      <button
                        key={file.fileName}
                        onClick={() => handleSelectFile(idx)}
                        style={{
                          ...styles.profileItem,
                          ...(idx === selectedFileIndex ? styles.profileItemActive : {})
                        }}
                      >
                        <span>📄 {file.fileName}</span>
                        <span style={styles.profileBadge}>{Object.keys(file.variables || {}).length} vars</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={styles.noProfiles}>No env files found. Add one to get started.</div>
                )}
              </div>

              {/* Main Key-Value Editor */}
              <div className="glass-panel" style={styles.editorArea}>
                {envFiles.length > 0 ? (
                  <>
                    <div style={styles.editorHeader}>
                      <span style={styles.currentFileText}>Editing: <strong style={{ color: 'var(--color-paper)' }}>{envFiles[selectedFileIndex].fileName}</strong></span>
                      <input
                        type="text"
                        placeholder="🔍 Search variables..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        style={styles.searchInput}
                      />
                    </div>

                    {/* Form to add a new key-value */}
                    <form onSubmit={handleAddVariable} style={styles.addForm}>
                      <input
                        type="text"
                        placeholder="NEW_VARIABLE_KEY"
                        value={newKey}
                        onChange={(e) => setNewKey(e.target.value)}
                        style={styles.addInputKey}
                        required
                      />
                      <input
                        type="text"
                        placeholder="value"
                        value={newValue}
                        onChange={(e) => setNewValue(e.target.value)}
                        style={styles.addInputValue}
                      />
                      <button type="submit" className="btn btn-secondary" style={styles.addBtn}>
                        + Add
                      </button>
                    </form>

                    {/* List of keys */}
                    <div style={styles.variablesList}>
                      {filteredKeys.length > 0 ? (
                        filteredKeys.map(key => (
                          <div key={key} style={styles.variableRow}>
                            <div style={styles.variableKeyCol}>
                              <span style={styles.variableKey}>{key}</span>
                            </div>
                            <div style={styles.variableValueCol}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <input
                                  type={hiddenKeys[key] !== false && isSensitive(key) ? "password" : "text"}
                                  value={variables[key] || ''}
                                  onChange={(e) => handleValueChange(key, e.target.value)}
                                  style={{ ...styles.variableInput, width: '100%' }}
                                />
                                {isSensitive(key) && (
                                  <button
                                    type="button"
                                    onClick={() => setHiddenKeys(prev => ({ ...prev, [key]: prev[key] === false }))}
                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px', padding: '4px' }}
                                    title={hiddenKeys[key] !== false ? "Show plain text value" : "Hide sensitive value"}
                                  >
                                    {hiddenKeys[key] !== false ? '👁️' : '🔒'}
                                  </button>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteVariable(key)}
                              style={styles.deleteBtn}
                              title="Delete variable"
                            >
                              ✕
                            </button>
                          </div>
                        ))
                      ) : (
                        <div style={styles.noVariables}>
                          {searchQuery ? 'No variables match your search query.' : 'No variables defined. Use the input bar above to add variables.'}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div style={styles.emptyState}>
                    Select or create an environment file to begin managing variables.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubTab === 'auditor' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* Scorecard Scanner Header Panel */}
              {loadingScan ? (
                <div className="glass-panel" style={{ padding: '20px', textAlign: 'center', color: 'var(--color-smoke)' }}>
                  Running cryptographical leak scanner...
                </div>
              ) : scannerData && (
                <div className="glass-panel" style={{ padding: '24px', display: 'flex', gap: '32px', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
                  <div style={{
                    width: '90px',
                    height: '90px',
                    borderRadius: '50%',
                    border: `4px solid ${getScoreColor(scannerData.score)}`,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: `0 0 16px ${getScoreColor(scannerData.score)}22`,
                  }}>
                    <span style={{ fontSize: '28px', fontWeight: 700, color: 'var(--color-paper)' }}>{scannerData.grade}</span>
                    <span style={{ fontSize: '10px', color: 'var(--color-smoke)', fontWeight: 600 }}>{scannerData.score} PTS</span>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '18px', color: 'var(--color-paper)', fontWeight: 500 }}>Active Security Scan Report</h3>
                    <p style={{ margin: '6px 0 0 0', fontSize: '13px', color: 'var(--color-smoke)', lineHeight: '1.5' }}>
                      Heuristics evaluated all environment profiles. Found <strong>{scannerData.alerts.length} security alerts</strong>.
                      {scannerData.score === 100 ? ' Ideal environment credentials protection profile detected.' : ' Follow recommendation logs below to secure and harden credentials.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Repository ignore audits */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <h3 style={{ ...styles.sectionTitle, margin: '0 0 12px 0' }}>Repository Secret Leak Prevention</h3>
                {auditData ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '8px', background: auditData.gitIgnored ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)', border: auditData.gitIgnored ? '1px solid rgba(34, 197, 94, 0.2)' : '1px solid rgba(239, 68, 68, 0.2)' }}>
                    <span style={{ fontSize: '20px' }}>{auditData.gitIgnored ? '🛡️' : '🚨'}</span>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '14px', color: auditData.gitIgnored ? '#4ade80' : '#f87171' }}>
                        {auditData.gitIgnored ? 'Profiles Ignored Safely' : 'Profiles Exposed to Remote repository!'}
                      </h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--color-smoke)' }}>
                        {auditData.gitIgnored
                          ? 'Excellent. Your .env files are correctly listed in your .gitignore file.'
                          : 'WARNING: Your .gitignore is missing .env tracking protection. Secrets could be committed to Git!'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div style={{ color: 'var(--color-smoke)', fontSize: '13px' }}>Loading ignore check...</div>
                )}
              </div>

              {/* Grid: Parity and Security list */}
              <div style={{ display: 'grid', gridTemplateColumns: 'var(--tool-columns, minmax(0, 1.2fr) minmax(0, 1fr))', gap: '24px' }}>
                <div className="glass-panel" style={{ padding: '24px' }}>
                  <h3 style={styles.sectionTitle}>Cross-Environment Parity (Key Check)</h3>
                  <p style={{ fontSize: '13px', color: 'var(--color-smoke)', marginTop: 0, marginBottom: '16px' }}>
                    Ensure all environment configuration variables are consistent.
                  </p>
                  {loadingAudit ? (
                    <div style={{ color: 'var(--color-smoke)', fontSize: '13px' }}>Analyzing key parity...</div>
                  ) : auditData && auditData.parityMismatches.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {auditData.parityMismatches.map((m) => (
                        <div key={m.key} style={{ padding: '12px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229, 229, 229, 0.04)', borderRadius: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '13px', color: 'var(--color-paper)', fontWeight: 600 }}>{m.key}</span>
                            <span style={{ fontSize: '11px', color: '#fbbf24', background: 'rgba(251, 191, 36, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>Mismatched</span>
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--color-smoke)', marginTop: '8px' }}>
                            Missing in: {m.missingIn.join(', ')}
                          </div>
                          <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                            {m.missingIn.map(file => (
                              <button
                                key={file}
                                onClick={() => handlePropagateKey(m.key, file)}
                                className="btn btn-secondary"
                                style={{ padding: '2px 8px', fontSize: '11px' }}
                              >
                                ➕ Sync key to {file}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: '#4ade80', fontSize: '13px', fontStyle: 'italic' }}>
                      🎉 Complete environment variable parity detected! All profiles match.
                    </div>
                  )}
                </div>

                <div className="glass-panel" style={{ padding: '24px' }}>
                  <h3 style={styles.sectionTitle}>Credentials Security Audit Findings</h3>
                  <p style={{ fontSize: '13px', color: 'var(--color-smoke)', marginTop: 0, marginBottom: '16px' }}>
                    Active scanner results checking passwords, URLs, and placeholders.
                  </p>
                  {loadingScan ? (
                    <div style={{ color: 'var(--color-smoke)', fontSize: '13px' }}>Scanning credentials...</div>
                  ) : scannerData && scannerData.alerts.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto' }}>
                      {scannerData.alerts.map((alert, index) => (
                        <div key={index} style={{ padding: '12px', background: alert.type === 'critical' ? 'rgba(239, 68, 68, 0.05)' : 'rgba(245, 158, 11, 0.05)', border: alert.type === 'critical' ? '1px solid rgba(239, 68, 68, 0.2)' : '1px solid rgba(245, 158, 11, 0.2)', borderRadius: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '13px', color: 'var(--color-paper)', fontWeight: 600 }}>{alert.key || 'Scan Issue'} <span style={{ fontSize: '11px', color: 'var(--color-smoke)' }}>({alert.file})</span></span>
                            <span style={{ fontSize: '10px', color: alert.type === 'critical' ? '#ef4444' : '#f59e0b', textTransform: 'uppercase', fontWeight: 700 }}>{alert.type}</span>
                          </div>
                          <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: 'var(--color-smoke)' }}>{alert.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: '#4ade80', fontSize: '13px', fontStyle: 'italic' }}>
                      🎉 No weak credentials or plaintext exposures detected by security scanner.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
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
  headerActions: {
    display: 'flex',
    gap: '12px',
  },
  actionBtn: {
    padding: '8px 16px',
    fontSize: '13px',
    height: 'auto',
  },
  loading: {
    fontSize: '14px',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
  },
  layout: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, 260px minmax(0, 1fr))',
    gap: '24px',
    height: 'var(--tool-height, calc(100vh - 180px))',
  },
  profileSelector: {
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
  profileList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  profileItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: 'transparent',
    border: '1px solid transparent',
    color: 'var(--color-mist)',
    padding: '10px 12px',
    borderRadius: '10px',
    cursor: 'pointer',
    fontSize: '14px',
    fontFamily: 'var(--font-dm-sans)',
    textAlign: 'left',
    transition: 'all 0.2s',
  },
  profileItemActive: {
    background: 'rgba(255,255,255,0.05)',
    color: 'var(--color-paper)',
    borderColor: 'rgba(229,229,229,0.08)',
  },
  profileBadge: {
    fontSize: '11px',
    background: 'rgba(255,255,255,0.05)',
    padding: '2px 8px',
    borderRadius: '999px',
    color: 'var(--color-smoke)',
  },
  noProfiles: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
  },
  editorArea: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
  },
  editorHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
    paddingBottom: '12px',
    marginBottom: '16px',
  },
  currentFileText: {
    fontSize: '14px',
    color: 'var(--color-mist)',
  },
  searchInput: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: 'var(--radius-pill)',
    padding: '6px 14px',
    color: 'var(--color-bone)',
    fontSize: '13px',
    outline: 'none',
    width: '200px',
  },
  addForm: {
    display: 'flex',
    gap: '10px',
    marginBottom: '16px',
  },
  addInputKey: {
    flexGrow: 1,
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '8px',
    padding: '8px 12px',
    color: 'var(--color-bone)',
    fontSize: '13px',
    fontFamily: 'monospace',
    outline: 'none',
  },
  addInputValue: {
    flexGrow: 2,
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: '8px',
    padding: '8px 12px',
    color: 'var(--color-bone)',
    fontSize: '13px',
    outline: 'none',
  },
  addBtn: {
    padding: '8px 16px',
    fontSize: '13px',
  },
  variablesList: {
    flexGrow: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  variableRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '8px 12px',
    background: 'rgba(255,255,255,0.01)',
    border: '1px solid rgba(229, 229, 229, 0.03)',
    borderRadius: '8px',
  },
  variableKeyCol: {
    width: '30%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  variableKey: {
    fontFamily: 'monospace',
    fontSize: '13px',
    color: 'var(--color-bone)',
    fontWeight: 600,
  },
  variableValueCol: {
    flexGrow: 1,
  },
  variableInput: {
    background: 'transparent',
    border: 'none',
    borderBottom: '1px dashed rgba(229,229,229,0.2)',
    color: 'var(--color-paper)',
    fontFamily: 'monospace',
    fontSize: '13px',
    padding: '4px 0',
    outline: 'none',
  },
  deleteBtn: {
    background: 'transparent',
    border: 'none',
    color: 'rgba(239, 68, 68, 0.6)',
    cursor: 'pointer',
    fontSize: '12px',
    padding: '4px 8px',
    transition: 'color 0.2s',
  },
  noVariables: {
    textAlign: 'center',
    color: 'var(--color-smoke)',
    fontSize: '13px',
    fontStyle: 'italic',
    padding: '40px 0',
  },
  emptyState: {
    textAlign: 'center',
    color: 'var(--color-smoke)',
    fontSize: '14px',
    fontStyle: 'italic',
    padding: '80px 0',
  },
};
