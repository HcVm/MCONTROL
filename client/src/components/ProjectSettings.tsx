import React, { useState, useEffect } from 'react';

interface ProjectSettingsProps {
  project: any;
  onAddProject: (projectData: any) => Promise<void>;
  onRefresh: () => void;
}

export const ProjectSettings: React.FC<ProjectSettingsProps> = ({
  project,
  onAddProject,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [gitRepoPath, setGitRepoPath] = useState('');
  const [migrationsPath, setMigrationsPath] = useState('');
  
  // Environment configs
  const [localDb, setLocalDb] = useState('postgresql://postgres:postgres@localhost:54322/postgres');
  const [localApi, setLocalApi] = useState('http://localhost:54321');
  const [stagingDb, setStagingDb] = useState('postgresql://postgres:postgres@localhost:54323/postgres');
  const [stagingApi, setStagingApi] = useState('https://staging.api.example.com');
  const [prodDb, setProdDb] = useState('postgresql://postgres:postgres@localhost:54324/postgres');
  const [prodApi, setProdApi] = useState('https://api.example.com');
  
  const [dbType, setDbType] = useState<'postgres' | 'mysql' | 'mongodb'>('postgres');
  
  const [submitting, setSubmitting] = useState(false);
  const [schemaData, setSchemaData] = useState<any>(null);
  const [selectedEnvSchema, setSelectedEnvSchema] = useState('local');
  const [loadingSchema, setLoadingSchema] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        projectName,
        gitRepoPath,
        migrationsPath,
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
    } catch (err) {
      alert('Failed to save project configuration');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Settings & Configuration</h2>
          <p style={styles.subtitle}>Manage workspace directories, environments, and check schema structures</p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="btn btn-primary"
        >
          {showAddForm ? 'Cancel' : '➕ Register Project'}
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleSubmit} className="glass-panel" style={styles.form}>
          <h3 style={styles.formTitle}>Add New Mission Control Target</h3>
          
          <div style={styles.formGroup}>
            <label style={styles.label}>Project Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Supabase E-Commerce App"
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
                placeholder="e.g. C:\users\dev\project-repo"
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
                placeholder="e.g. C:\users\dev\project-repo\supabase\migrations"
                value={migrationsPath}
                onChange={(e) => setMigrationsPath(e.target.value)}
                style={styles.input}
              />
            </div>
          </div>

          <div style={styles.formGroup}>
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
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Registering...' : 'Confirm Registration'}
          </button>
        </form>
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
            </div>
          </div>

          <div className="glass-panel" style={styles.detailCard}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={styles.cardTitle}>Live Database Schemas</h3>
              <select
                value={selectedEnvSchema}
                onChange={(e) => setSelectedEnvSchema(e.target.value)}
                style={{ ...styles.select, width: '120px', padding: '6px 10px' }}
              >
                <option value="local">LOCAL</option>
                <option value="staging">STAGING</option>
                <option value="production">PRODUCTION</option>
              </select>
            </div>

            {loadingSchema ? (
              <div>Loading structural tables...</div>
            ) : schemaData && schemaData.tables ? (
              <div style={styles.schemaList}>
                {schemaData.tables.map((table: any) => (
                  <div key={table.name} style={styles.schemaItem}>
                    <div style={styles.schemaHeader}>
                      <span style={styles.tableName}>📁 {table.name}</span>
                      <span style={styles.rowCountBadge}>{table.rows ?? 0} rows</span>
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
        </div>
      )}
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
  form: {
    padding: '32px',
    marginBottom: '36px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  formTitle: {
    fontSize: '1.25rem',
    fontWeight: 700,
    marginBottom: '8px',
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
    fontSize: '0.85rem',
    fontWeight: 600,
    color: 'var(--text-muted)',
  },
  input: {
    background: 'var(--bg-darker)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    color: 'var(--text-main)',
    padding: '12px 16px',
    fontSize: '0.95rem',
    outline: 'none',
    width: '100%',
  },
  inputCompact: {
    background: 'var(--bg-darker)',
    border: '1px solid var(--border-color)',
    borderRadius: '6px',
    color: 'var(--text-main)',
    padding: '8px 12px',
    fontSize: '0.85rem',
    outline: 'none',
    width: '100%',
  },
  select: {
    background: 'var(--bg-darker)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    color: 'var(--text-main)',
    padding: '12px 16px',
    fontSize: '0.95rem',
    outline: 'none',
    cursor: 'pointer',
  },
  subHeading: {
    fontSize: '1rem',
    fontWeight: 600,
    marginTop: '12px',
    color: 'var(--text-muted)',
  },
  envContainer: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '16px',
    marginBottom: '10px',
  },
  envBlock: {
    background: 'rgba(255, 255, 255, 0.02)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  envBlockTitle: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#ffffff',
  },
  detailsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '28px',
  },
  detailCard: {
    padding: '24px',
  },
  cardTitle: {
    fontSize: '1.1rem',
    fontWeight: 600,
    marginBottom: '16px',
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
    fontSize: '0.8rem',
    color: 'var(--text-muted)',
  },
  metaVal: {
    fontSize: '0.9rem',
    fontFamily: 'var(--font-mono)',
    background: 'rgba(255,255,255,0.04)',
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
    background: 'rgba(255, 255, 255, 0.02)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    padding: '12px 16px',
  },
  schemaHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
  },
  tableName: {
    fontSize: '0.9rem',
    fontWeight: 600,
  },
  rowCountBadge: {
    fontSize: '0.75rem',
    color: 'var(--secondary)',
    background: 'rgba(6, 182, 212, 0.1)',
    padding: '2px 8px',
    borderRadius: '4px',
  },
  columnsList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
  },
  columnName: {
    fontSize: '0.7rem',
    fontFamily: 'var(--font-mono)',
    background: 'rgba(255,255,255,0.05)',
    color: 'var(--text-muted)',
    padding: '2px 6px',
    borderRadius: '4px',
  },
  schemaError: {
    color: 'var(--text-muted)',
    fontSize: '0.85rem',
    fontStyle: 'italic',
  },
};
