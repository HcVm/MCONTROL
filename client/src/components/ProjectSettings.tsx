import React, { useState, useEffect } from 'react';

interface ProjectSettingsProps {
  project: any;
  onAddProject: (projectData: any) => Promise<void>;
  onCloneProject?: (cloneData: any) => Promise<void>;
}

export const ProjectSettings: React.FC<ProjectSettingsProps> = ({
  project,
  onAddProject,
  onCloneProject,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [activeFormTab, setActiveFormTab] = useState<'register' | 'clone'>('register');
  const [projectName, setProjectName] = useState('');
  const [gitRepoPath, setGitRepoPath] = useState('');
  const [migrationsPath, setMigrationsPath] = useState('');
  
  // Clone repository states
  const [cloneRepoUrl, setCloneRepoUrl] = useState('');
  const [cloneOutputPath, setCloneOutputPath] = useState('');
  const [cloneProjectName, setCloneProjectName] = useState('');
  const [cloneDbType, setCloneDbType] = useState<'postgres' | 'mysql' | 'mongodb'>('postgres');
  const [cloning, setCloning] = useState(false);
  
  // Environment configs
  const [localDb, setLocalDb] = useState('postgresql://postgres:postgres@localhost:54322/postgres');
  const [localApi, setLocalApi] = useState('http://localhost:54321');
  const [stagingDb, setStagingDb] = useState('postgresql://postgres:postgres@localhost:54323/postgres');
  const [stagingApi, setStagingApi] = useState('https://staging.api.example.com');
  const [prodDb, setProdDb] = useState('postgresql://postgres:postgres@localhost:54324/postgres');
  const [prodApi, setProdApi] = useState('https://api.example.com');
  
  const [dbType, setDbType] = useState<'postgres' | 'mysql' | 'mongodb'>('postgres');
  
  // Git Provider settings
  const [gitProvider, setGitProvider] = useState<'github' | 'gitlab' | 'none'>('none');
  const [repoOwner, setRepoOwner] = useState('');
  const [repoName, setRepoName] = useState('');
  const [gitToken, setGitToken] = useState('');

  // Webhooks states
  const [webhooks, setWebhooks] = useState<Array<{ name: string; url: string; triggerOn: 'migration_success' | 'branch_checkout' }>>([]);
  const [newWhName, setNewWhName] = useState('');
  const [newWhUrl, setNewWhUrl] = useState('');
  const [newWhTrigger, setNewWhTrigger] = useState<'migration_success' | 'branch_checkout'>('migration_success');

  const [submitting, setSubmitting] = useState(false);
  const [schemaData, setSchemaData] = useState<any>(null);
  const [selectedEnvSchema, setSelectedEnvSchema] = useState('local');
  const [loadingSchema, setLoadingSchema] = useState(false);

  // Remote connection states
  const [remoteAccessEnabled, setRemoteAccessEnabled] = useState(false);
  const [remoteToken, setRemoteToken] = useState('');
  const [localIp, setLocalIp] = useState('127.0.0.1');
  const [serverPort, setServerPort] = useState(5000);
  const [savingRemote, setSavingRemote] = useState(false);

  const fetchRemoteConfig = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/system/remote-config');
      if (res.ok) {
        const data = await res.json();
        setRemoteAccessEnabled(data.remoteAccessEnabled);
        setRemoteToken(data.remoteToken);
        setLocalIp(data.localIp);
        setServerPort(data.port);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleRemoteAccess = async (enabled: boolean) => {
    setSavingRemote(true);
    try {
      const res = await fetch('http://localhost:5000/api/system/remote-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remoteAccessEnabled: enabled })
      });
      if (res.ok) {
        const data = await res.json();
        setRemoteAccessEnabled(data.remoteAccessEnabled);
        setRemoteToken(data.remoteToken);
      }
    } catch {
      alert('Failed to update remote access settings.');
    } finally {
      setSavingRemote(false);
    }
  };

  const handleRegenerateRemoteToken = async () => {
    setSavingRemote(true);
    try {
      const res = await fetch('http://localhost:5000/api/system/remote-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regenerateToken: true })
      });
      if (res.ok) {
        const data = await res.json();
        setRemoteToken(data.remoteToken);
        alert('Remote access token successfully regenerated!');
      }
    } catch {
      alert('Failed to regenerate access token.');
    } finally {
      setSavingRemote(false);
    }
  };

  const [tunnelRunning, setTunnelRunning] = useState(false);
  const [tunnelUrl, setTunnelUrl] = useState('');

  const fetchTunnelStatus = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/system/tunnel/status');
      if (res.ok) {
        const data = await res.json();
        setTunnelRunning(data.running);
        setTunnelUrl(data.url);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleTunnel = async () => {
    const action = tunnelRunning ? 'stop' : 'start';
    try {
      const res = await fetch(`http://localhost:5000/api/system/tunnel/${action}`, {
        method: 'POST'
      });
      if (res.ok) {
        setTimeout(fetchTunnelStatus, 1500);
      }
    } catch {
      alert('Error toggling tunnel daemon.');
    }
  };

  useEffect(() => {
    fetchRemoteConfig();
    fetchTunnelStatus();
  }, []);

  useEffect(() => {
    let interval: any;
    if (remoteAccessEnabled) {
      interval = setInterval(fetchTunnelStatus, 3000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [remoteAccessEnabled]);

  // Testing connection states
  const [testResult, setTestResult] = useState<Record<string, { success: boolean; latencyMs?: number; error?: string }>>({});
  const [testingEnv, setTestingEnv] = useState<string | null>(null);

  const testConnection = async (envName: string, connectionString: string) => {
    setTestingEnv(envName);
    try {
      const res = await fetch('http://localhost:5000/api/projects/0/db/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dbConfig: {
            type: dbType,
            connectionString
          }
        })
      });
      const data = await res.json();
      setTestResult((prev: any) => ({
        ...prev,
        [envName]: data.success ? { success: true, latencyMs: data.latencyMs } : { success: false, error: data.error }
      }));
    } catch (err: any) {
      setTestResult((prev: any) => ({
        ...prev,
        [envName]: { success: false, error: 'Network error connecting to backend' }
      }));
    } finally {
      setTestingEnv(null);
    }
  };

  // Fetch schema summary for visual verification
  const fetchSchema = async () => {
    if (!project) return;
    setLoadingSchema(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/0/db/schema/${selectedEnvSchema}`);
      const data = await res.json();
      setSchemaData(data);
    } catch (err) {
      console.error(err);
      setSchemaData(null);
    } finally {
      setLoadingSchema(false);
    }
  };

  useEffect(() => {
    fetchSchema();
  }, [project, selectedEnvSchema]);

  const handleAddWebhook = () => {
    if (!newWhName || !newWhUrl) return;
    setWebhooks((prev: any[]) => [...prev, { name: newWhName, url: newWhUrl, triggerOn: newWhTrigger }]);
    setNewWhName('');
    setNewWhUrl('');
  };

  const handleRemoveWebhook = (index: number) => {
    setWebhooks((prev: any[]) => prev.filter((_: any, idx: number) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        projectName,
        gitRepoPath,
        migrationsPath,
        gitProvider,
        repoOwner,
        repoName,
        gitToken,
        webhooks,
        environments: {
          local: { name: 'local', db: { type: dbType, connectionString: localDb }, apiUrl: localApi },
          staging: { name: 'staging', db: { type: dbType, connectionString: stagingDb }, apiUrl: stagingApi },
          production: { name: 'production', db: { type: dbType, connectionString: prodDb }, apiUrl: prodApi }
        }
      };
      await onAddProject(payload);
      setShowAddForm(false);
      // Reset form
      setProjectName('');
      setGitRepoPath('');
      setMigrationsPath('');
      setWebhooks([]);
    } catch (err) {
      alert('Failed to save project configuration');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneRepoUrl || !cloneOutputPath || !cloneProjectName || !onCloneProject) return;
    setCloning(true);
    try {
      await onCloneProject({
        repoUrl: cloneRepoUrl,
        outputPath: cloneOutputPath,
        projectName: cloneProjectName,
        dbType: cloneDbType
      });
      setShowAddForm(false);
      setCloneRepoUrl('');
      setCloneOutputPath('');
      setCloneProjectName('');
      alert('Project cloned and registered successfully!');
    } catch (err) {
      alert('Cloning project failed');
    } finally {
      setCloning(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Configuration</h2>
          <p style={styles.subtitle}>Manage workspace directories, environments, and audit database schemas</p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="btn btn-primary"
        >
          {showAddForm ? 'Cancel' : '➕ Register Target'}
        </button>
      </div>

      {showAddForm && (
        <div className="glass-panel" style={styles.form}>
          <div style={{ display: 'flex', gap: '16px', borderBottom: '1px solid rgba(229,229,229,0.06)', paddingBottom: '12px', marginBottom: '20px' }}>
            <button
              type="button"
              onClick={() => setActiveFormTab('register')}
              className="btn"
              style={{
                background: activeFormTab === 'register' ? 'rgba(255,255,255,0.05)' : 'transparent',
                border: activeFormTab === 'register' ? '1px solid rgba(229,229,229,0.08)' : 'none',
                color: activeFormTab === 'register' ? 'var(--color-paper)' : 'var(--color-smoke)',
                borderRadius: 'var(--radius-pill)',
                padding: '6px 14px',
                fontSize: '14px',
                cursor: 'pointer'
              }}
            >
              🔍 Register Local Path
            </button>
            {onCloneProject && (
              <button
                type="button"
                onClick={() => setActiveFormTab('clone')}
                className="btn"
                style={{
                  background: activeFormTab === 'clone' ? 'rgba(255,255,255,0.05)' : 'transparent',
                  border: activeFormTab === 'clone' ? '1px solid rgba(229,229,229,0.08)' : 'none',
                  color: activeFormTab === 'clone' ? 'var(--color-paper)' : 'var(--color-smoke)',
                  borderRadius: 'var(--radius-pill)',
                  padding: '6px 14px',
                  fontSize: '14px',
                  cursor: 'pointer'
                }}
              >
                📥 Clone Remote Repo
              </button>
            )}
          </div>

          {activeFormTab === 'register' ? (
            <form onSubmit={handleSubmit}>
              <h3 style={styles.formTitle}>Add New Mission Control Target</h3>
              
              <div style={styles.formGroup}>
                <label style={styles.label}>Project Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Supabase App"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  style={styles.input}
                />
              </div>

              <div style={styles.formRow}>
                <div style={{ ...styles.formGroup, flex: 1 }}>
                  <label style={styles.label}>Git Repository Absolute Path</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. D:\PROYECTS\MCONTROL"
                    value={gitRepoPath}
                    onChange={(e) => setGitRepoPath(e.target.value)}
                    style={styles.input}
                  />
                </div>
                <div style={{ ...styles.formGroup, flex: 1 }}>
                  <label style={styles.label}>Migrations Absolute Path</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. D:\PROYECTS\MCONTROL\supabase\migrations"
                    value={migrationsPath}
                    onChange={(e) => setMigrationsPath(e.target.value)}
                    style={styles.input}
                  />
                </div>
              </div>

              <div style={styles.formRow}>
                <div style={{ ...styles.formGroup, flex: 1 }}>
                  <label style={styles.label}>Database Engine Type</label>
                  <select
                    value={dbType}
                    onChange={(e) => setDbType(e.target.value as any)}
                    style={styles.select}
                  >
                    <option value="postgres">PostgreSQL / Supabase</option>
                    <option value="mysql">MySQL / MariaDB</option>
                    <option value="mongodb">MongoDB</option>
                  </select>
                </div>
                <div style={{ ...styles.formGroup, flex: 1 }}>
                  <label style={styles.label}>Git Provider API</label>
                  <select
                    value={gitProvider}
                    onChange={(e) => setGitProvider(e.target.value as any)}
                    style={styles.select}
                  >
                    <option value="none">None (Local Only)</option>
                    <option value="github">GitHub</option>
                    <option value="gitlab">GitLab</option>
                  </select>
                </div>
              </div>

              {gitProvider !== 'none' && (
                <div style={styles.formRow}>
                  <div style={{ ...styles.formGroup, flex: 1 }}>
                    <label style={styles.label}>Repository Owner / Group</label>
                    <input
                      type="text"
                      placeholder="e.g. facebook"
                      value={repoOwner}
                      onChange={(e) => setRepoOwner(e.target.value)}
                      style={styles.input}
                    />
                  </div>
                  <div style={{ ...styles.formGroup, flex: 1 }}>
                    <label style={styles.label}>Repository Name</label>
                    <input
                      type="text"
                      placeholder="e.g. react"
                      value={repoName}
                      onChange={(e) => setRepoName(e.target.value)}
                      style={styles.input}
                    />
                  </div>
                  <div style={{ ...styles.formGroup, flex: 1 }}>
                    <label style={styles.label}>Access Token (Optional)</label>
                    <input
                      type="password"
                      placeholder="ghp_token..."
                      value={gitToken}
                      onChange={(e) => setGitToken(e.target.value)}
                      style={styles.input}
                    />
                  </div>
                </div>
              )}

              <h4 style={styles.subHeading}>Environment Connection Strings</h4>
              
              <div style={styles.envContainer}>
                <div style={styles.envBlock}>
                  <h5 style={styles.envBlockTitle}>Local (Development)</h5>
                  <input
                    type="text"
                    placeholder="Connection URI"
                    value={localDb}
                    onChange={(e) => setLocalDb(e.target.value)}
                    style={styles.inputCompact}
                  />
                  <input
                    type="text"
                    placeholder="API endpoint URL"
                    value={localApi}
                    onChange={(e) => setLocalApi(e.target.value)}
                    style={styles.inputCompact}
                  />
                  <button
                    type="button"
                    onClick={() => testConnection('local', localDb)}
                    className="btn btn-secondary"
                    style={styles.testBtn}
                    disabled={testingEnv === 'local'}
                  >
                    {testingEnv === 'local' ? 'Testing...' : 'Test Connection'}
                  </button>
                  {testResult['local'] && (
                    <div style={testResult['local'].success ? styles.testSuccessText : styles.testErrorText}>
                      {testResult['local'].success ? `Connected (${testResult['local'].latencyMs}ms)` : `Failed: ${testResult['local'].error}`}
                    </div>
                  )}
                </div>

                <div style={styles.envBlock}>
                  <h5 style={styles.envBlockTitle}>Staging (Pre-Production)</h5>
                  <input
                    type="text"
                    placeholder="Connection URI"
                    value={stagingDb}
                    onChange={(e) => setStagingDb(e.target.value)}
                    style={styles.inputCompact}
                  />
                  <input
                    type="text"
                    placeholder="API endpoint URL"
                    value={stagingApi}
                    onChange={(e) => setStagingApi(e.target.value)}
                    style={styles.inputCompact}
                  />
                  <button
                    type="button"
                    onClick={() => testConnection('staging', stagingDb)}
                    className="btn btn-secondary"
                    style={styles.testBtn}
                    disabled={testingEnv === 'staging'}
                  >
                    {testingEnv === 'staging' ? 'Testing...' : 'Test Connection'}
                  </button>
                  {testResult['staging'] && (
                    <div style={testResult['staging'].success ? styles.testSuccessText : styles.testErrorText}>
                      {testResult['staging'].success ? `Connected (${testResult['staging'].latencyMs}ms)` : `Failed: ${testResult['staging'].error}`}
                    </div>
                  )}
                </div>

                <div style={styles.envBlock}>
                  <h5 style={styles.envBlockTitle}>Production</h5>
                  <input
                    type="text"
                    placeholder="Connection URI"
                    value={prodDb}
                    onChange={(e) => setProdDb(e.target.value)}
                    style={styles.inputCompact}
                  />
                  <input
                    type="text"
                    placeholder="API endpoint URL"
                    value={prodApi}
                    onChange={(e) => setProdApi(e.target.value)}
                    style={styles.inputCompact}
                  />
                  <button
                    type="button"
                    onClick={() => testConnection('production', prodDb)}
                    className="btn btn-secondary"
                    style={styles.testBtn}
                    disabled={testingEnv === 'production'}
                  >
                    {testingEnv === 'production' ? 'Testing...' : 'Test Connection'}
                  </button>
                  {testResult['production'] && (
                    <div style={testResult['production'].success ? styles.testSuccessText : styles.testErrorText}>
                      {testResult['production'].success ? `Connected (${testResult['production'].latencyMs}ms)` : `Failed: ${testResult['production'].error}`}
                    </div>
                  )}
                </div>
              </div>

              <h4 style={styles.subHeading}>Deployment Webhooks</h4>
              <div style={styles.webhookFormRow}>
                <input
                  type="text"
                  placeholder="Webhook Name"
                  value={newWhName}
                  onChange={(e) => setNewWhName(e.target.value)}
                  style={{ ...styles.inputCompact, flex: 1 }}
                />
                <input
                  type="text"
                  placeholder="Target URL (HTTP POST)"
                  value={newWhUrl}
                  onChange={(e) => setNewWhUrl(e.target.value)}
                  style={{ ...styles.inputCompact, flex: 2 }}
                />
                <select
                  value={newWhTrigger}
                  onChange={(e) => setNewWhTrigger(e.target.value as any)}
                  style={{ ...styles.select, padding: '8px 12px', height: '36px', fontSize: '13px' }}
                >
                  <option value="migration_success">Migration Success</option>
                  <option value="branch_checkout">Branch Checkout</option>
                </select>
                <button type="button" onClick={handleAddWebhook} className="btn btn-secondary" style={{ height: '36px' }}>
                  Add Webhook
                </button>
              </div>

              {webhooks.length > 0 && (
                <div style={styles.webhooksList}>
                  {webhooks.map((wh: any, index: number) => (
                    <div key={index} style={styles.webhookChip}>
                      <span>{wh.name} ({wh.triggerOn}) • <small style={{ color: 'var(--color-smoke)' }}>{wh.url}</small></span>
                      <button type="button" onClick={() => handleRemoveWebhook(index)} style={styles.removeChipBtn}>×</button>
                    </div>
                  ))}
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ marginTop: '20px' }} disabled={submitting}>
                {submitting ? 'Registering...' : 'Confirm Registration'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCloneSubmit}>
              <h3 style={styles.formTitle}>Clone Remote Git Repository</h3>
              
              <div style={styles.formGroup}>
                <label style={styles.label}>Remote Repository URL (HTTPS)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. https://github.com/user/my-repo.git"
                  value={cloneRepoUrl}
                  onChange={(e) => setCloneRepoUrl(e.target.value)}
                  style={styles.input}
                  disabled={cloning}
                />
              </div>

              <div style={styles.formRow}>
                <div style={{ ...styles.formGroup, flex: 2 }}>
                  <label style={styles.label}>Output Folder Location (Absolute Local Path)</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. D:\PROYECTS\my-repo"
                    value={cloneOutputPath}
                    onChange={(e) => setCloneOutputPath(e.target.value)}
                    style={styles.input}
                    disabled={cloning}
                  />
                </div>
                <div style={{ ...styles.formGroup, flex: 1 }}>
                  <label style={styles.label}>Project Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. My Repo Service"
                    value={cloneProjectName}
                    onChange={(e) => setCloneProjectName(e.target.value)}
                    style={styles.input}
                    disabled={cloning}
                  />
                </div>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Database Engine Setup</label>
                <select
                  value={cloneDbType}
                  onChange={(e) => setCloneDbType(e.target.value as any)}
                  style={styles.select}
                  disabled={cloning}
                >
                  <option value="postgres">PostgreSQL / Supabase</option>
                  <option value="mysql">MySQL / MariaDB</option>
                  <option value="mongodb">MongoDB</option>
                </select>
              </div>

              <button type="submit" className="btn btn-primary" style={{ marginTop: '20px' }} disabled={cloning}>
                {cloning ? 'Cloning & Staging...' : 'Clone & Auto-Register Target'}
              </button>
            </form>
          )}
        </div>
      )}

      {project && (
        <div style={styles.detailsGrid}>
          <div className="glass-panel" style={styles.detailCard}>
            <h3 style={styles.cardTitle}>Directory Mapping</h3>
            <div style={styles.metaInfo}>
              <div style={styles.metaItem}>
                <span style={styles.metaKey}>Repo Directory:</span>
                <span style={styles.metaVal}>{project.gitRepoPath}</span>
              </div>
              <div style={styles.metaItem}>
                <span style={styles.metaKey}>Migrations Directory:</span>
                <span style={styles.metaVal}>{project.migrationsPath}</span>
              </div>
              {project.gitProvider && project.gitProvider !== 'none' && (
                <div style={styles.metaItem}>
                  <span style={styles.metaKey}>Enriched Git API Mapping:</span>
                  <span style={styles.metaVal}>{project.gitProvider.toUpperCase()} — {project.repoOwner}/{project.repoName}</span>
                </div>
              )}
              {project.gitToken && (
                <div style={styles.metaItem}>
                  <span style={styles.metaKey}>Personal Access Token:</span>
                  <span style={styles.metaVal}>•••••••• (Configured)</span>
                </div>
              )}
              {project.webhooks && project.webhooks.length > 0 && (
                <div style={styles.metaItem}>
                  <span style={styles.metaKey}>Registered Webhooks:</span>
                  <div style={{ ...styles.webhooksList, marginTop: '8px' }}>
                    {project.webhooks.map((wh: any, index: number) => (
                      <div key={index} style={{ ...styles.webhookChip, padding: '6px 12px', fontSize: '13px' }}>
                        <span>{wh.name} ({wh.triggerOn}) • <small style={{ color: 'var(--color-smoke)' }}>{wh.url}</small></span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="glass-panel" style={styles.detailCard}>
            <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={styles.cardTitle}>Structural Schema</h3>
              <select
                value={selectedEnvSchema}
                onChange={(e) => setSelectedEnvSchema(e.target.value)}
                style={{ ...styles.select, width: '120px', padding: '6px 10px', height: '32px', fontSize: '13px' }}
              >
                <option value="local">LOCAL</option>
                <option value="staging">STAGING</option>
                <option value="production">PRODUCTION</option>
              </select>
            </div>

            {loadingSchema ? (
              <div style={styles.schemaError}>Loading structural schemas...</div>
            ) : schemaData && schemaData.tables ? (
              <div style={styles.schemaList}>
                {schemaData.tables.map((table: any) => (
                  <div key={table.name} style={styles.schemaItem}>
                    <div style={styles.schemaHeader}>
                      <span style={styles.tableName}>📁 {table.name}</span>
                      <span style={styles.rowCountBadge}>{table.rows ?? 0} records</span>
                    </div>
                    {table.columns && table.columns.length > 0 && (
                      <div style={styles.columnsList}>
                        {table.columns.slice(0, 6).map((c: string) => (
                          <span key={c} style={styles.columnName}>{c}</span>
                        ))}
                        {table.columns.length > 6 && <span style={styles.columnName}>+{table.columns.length - 6} more</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={styles.schemaError}>Failed to connect or fetch database tables schema</div>
            )}
          </div>

          {/* Remote Connectivity & Gateway Settings */}
          <div className="glass-panel" style={{ ...styles.detailCard, gridColumn: 'span 2', marginTop: '24px' }}>
            <h3 style={styles.cardTitle}>🌐 Remote Connectivity & Security</h3>
            <p style={{ fontSize: '13px', color: 'var(--color-smoke)', marginTop: 0, marginBottom: '20px' }}>
              Expose this Mission Control server to other devices on your local network (LAN) or secure tunnels.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'var(--tool-columns, minmax(0, 1.2fr) minmax(0, 1fr))', gap: '24px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.04)', borderRadius: '8px' }}>
                  <div>
                    <span style={{ fontSize: '14px', color: 'var(--color-paper)', fontWeight: 600, display: 'block' }}>Enable Remote Access</span>
                    <span style={{ fontSize: '12px', color: 'var(--color-smoke)' }}>Blocks remote connections when disabled.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={remoteAccessEnabled}
                    onChange={(e) => handleToggleRemoteAccess(e.target.checked)}
                    disabled={savingRemote}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                </div>

                {remoteAccessEnabled && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '16px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.04)', borderRadius: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--color-mist)', fontWeight: 600 }}>BEARER SECURITY TOKEN</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        readOnly
                        value={remoteToken}
                        style={{
                          background: 'var(--color-void)',
                          border: '1px solid rgba(229, 229, 229, 0.08)',
                          borderRadius: '6px',
                          padding: '6px 12px',
                          color: 'var(--color-bone)',
                          fontFamily: 'var(--font-geist)',
                          fontSize: '12px',
                          flexGrow: 1
                        }}
                      />
                      <button
                        onClick={handleRegenerateRemoteToken}
                        className="btn btn-secondary"
                        disabled={savingRemote}
                        style={{ padding: '0 10px', fontSize: '11px' }}
                      >
                        🔄 New Token
                      </button>
                    </div>
                    <span style={{ fontSize: '11px', color: '#fbbf24' }}>
                      ⚠️ Send this token inside the <code>Authorization: Bearer &lt;token&gt;</code> header of your requests.
                    </span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ padding: '16px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.04)', borderRadius: '8px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--color-mist)', fontWeight: 600, display: 'block', marginBottom: '8px' }}>CONNECTION PATHWAYS</span>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                      <span style={{ color: 'var(--color-smoke)' }}>Local:</span>
                      <span style={{ fontFamily: 'var(--font-geist)', color: 'var(--color-paper)' }}>http://localhost:{serverPort}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                      <span style={{ color: 'var(--color-smoke)' }}>LAN Network IP:</span>
                      <span style={{ fontFamily: 'var(--font-geist)', color: '#4ade80', fontWeight: 600 }}>http://{localIp}:{serverPort}</span>
                    </div>
                  </div>
                </div>

                <div style={{ padding: '16px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.04)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: 'var(--color-mist)', fontWeight: 600 }}>SECURE INTERNET TUNNEL</span>
                    <button
                      onClick={handleToggleTunnel}
                      className="btn btn-secondary"
                      style={{ padding: '4px 8px', fontSize: '11px', height: '22px' }}
                    >
                      {tunnelRunning ? '⏹ Stop Tunnel' : '⚡ Start Tunnel'}
                    </button>
                  </div>
                  {tunnelRunning ? (
                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--color-smoke)', display: 'block', marginBottom: '4px' }}>Public HTTPS Access URL:</span>
                      <input
                        type="text"
                        readOnly
                        value={tunnelUrl || 'Initializing tunnel link...'}
                        onClick={(e) => {
                          if (tunnelUrl) {
                            (e.target as HTMLInputElement).select();
                            navigator.clipboard.writeText(tunnelUrl);
                            alert('URL copied! Access this link from any remote device.');
                          }
                        }}
                        style={{
                          background: 'var(--color-void)',
                          border: '1px solid rgba(229, 229, 229, 0.08)',
                          borderRadius: '6px',
                          padding: '6px 12px',
                          color: '#34d399',
                          fontFamily: 'var(--font-geist)',
                          fontSize: '11px',
                          width: '100%',
                          cursor: 'pointer'
                        }}
                      />
                    </div>
                  ) : (
                    <span style={{ fontSize: '11px', color: 'var(--color-smoke)' }}>
                      Start the localtunnel daemon to get a secure public URL automatically.
                    </span>
                  )}
                </div>
              </div>
            </div>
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
  form: {
    padding: '32px',
    marginBottom: '36px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    borderRadius: 'var(--radius-cards)',
  },
  formTitle: {
    fontSize: '1.25rem',
    fontWeight: 500,
    fontFamily: 'var(--font-geist)',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  formRow: {
    display: 'flex',
    gap: '20px',
  },
  label: {
    fontSize: '13px',
    fontWeight: 500,
    color: 'var(--color-smoke)',
  },
  input: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)',
    color: 'var(--color-bone)',
    padding: '12px 16px',
    fontSize: '15px',
    outline: 'none',
    width: '100%',
    fontFamily: 'var(--font-dm-sans)',
  },
  inputCompact: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: '8px',
    color: 'var(--color-bone)',
    padding: '8px 12px',
    fontSize: '14px',
    outline: 'none',
    width: '100%',
    fontFamily: 'var(--font-dm-sans)',
  },
  select: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)',
    color: 'var(--color-bone)',
    padding: '12px 16px',
    fontSize: '15px',
    outline: 'none',
    cursor: 'pointer',
    fontFamily: 'var(--font-dm-sans)',
  },
  subHeading: {
    fontSize: '15px',
    fontWeight: 500,
    marginTop: '12px',
    color: 'var(--color-smoke)',
  },
  envContainer: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '16px',
    marginBottom: '10px',
  },
  envBlock: {
    background: 'rgba(255, 255, 255, 0.01)',
    border: '1px solid rgba(229, 229, 229, 0.06)',
    borderRadius: '10px',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  envBlockTitle: {
    fontSize: '14px',
    fontWeight: 500,
    color: 'var(--color-bone)',
  },
  testBtn: {
    fontSize: '13px',
    height: '32px',
    width: '100%',
    background: 'transparent',
    borderColor: 'rgba(229, 229, 229, 0.1)',
  },
  testSuccessText: {
    fontSize: '12px',
    color: '#34d399',
    fontWeight: 500,
    textAlign: 'center',
  },
  testErrorText: {
    fontSize: '12px',
    color: '#f87171',
    fontWeight: 500,
    wordBreak: 'break-all',
    textAlign: 'center',
  },
  webhookFormRow: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
  },
  webhooksList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  webhookChip: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: 'rgba(255, 255, 255, 0.02)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: '8px',
    padding: '8px 16px',
    fontSize: '14px',
  },
  removeChipBtn: {
    background: 'transparent',
    border: 'none',
    color: '#f87171',
    cursor: 'pointer',
    fontSize: '1.2rem',
  },
  detailsGrid: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, minmax(0, 1fr) minmax(0, 1fr))',
    gap: '28px',
  },
  detailCard: {
    padding: '24px',
    borderRadius: 'var(--radius-cards)',
  },
  cardTitle: {
    fontSize: '18px',
    fontWeight: 500,
    fontFamily: 'var(--font-geist)',
  },
  metaInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  metaItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  metaKey: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
  },
  metaVal: {
    fontSize: '14px',
    fontFamily: 'var(--font-geist)',
    background: 'rgba(255,255,255,0.03)',
    padding: '6px 10px',
    borderRadius: '6px',
    wordBreak: 'break-all',
  },
  schemaList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    maxHeight: '380px',
    overflowY: 'auto',
    paddingRight: '6px',
  },
  schemaItem: {
    background: 'rgba(255, 255, 255, 0.01)',
    border: '1px solid rgba(229, 229, 229, 0.06)',
    borderRadius: '10px',
    padding: '12px 16px',
  },
  schemaHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
  },
  tableName: {
    fontSize: '15px',
    fontWeight: 500,
    color: 'var(--color-bone)',
  },
  rowCountBadge: {
    fontSize: '13px',
    color: 'var(--color-bone)',
    background: 'rgba(255, 255, 255, 0.04)',
    padding: '2px 8px',
    borderRadius: '6px',
    border: '1px solid rgba(229, 229, 229, 0.08)',
  },
  columnsList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
  },
  columnName: {
    fontSize: '12px',
    fontFamily: 'var(--font-geist)',
    background: 'rgba(255,255,255,0.03)',
    color: 'var(--color-smoke)',
    padding: '2px 6px',
    borderRadius: '4px',
  },
  schemaError: {
    color: 'var(--color-smoke)',
    fontSize: '14px',
    fontStyle: 'italic',
  },
};
