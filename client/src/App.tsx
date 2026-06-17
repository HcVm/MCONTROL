import { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { GitPipeline } from './components/GitPipeline';
import { MigrationsMatrix } from './components/MigrationsMatrix';
import { ProjectSettings } from './components/ProjectSettings';

interface Project {
  projectName: string;
  gitRepoPath: string;
  migrationsPath: string;
  environments: Record<string, any>;
}

function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectIndex, setActiveProjectIndex] = useState(0);
  const [activeTab, setActiveTab] = useState('environments');
  
  // Loaded state metrics
  const [healthData, setHealthData] = useState<Record<string, any> | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  
  const [gitBranches, setGitBranches] = useState<any[]>([]);
  const [gitStatus, setGitStatus] = useState<any>(null);
  const [gitLoading, setGitLoading] = useState(false);
  
  const [migrations, setMigrations] = useState<any[]>([]);
  const [migrationsLoading, setMigrationsLoading] = useState(false);

  // Diff Modal states
  const [showDiffModal, setShowDiffModal] = useState(false);
  const [diffContent, setDiffContent] = useState('');
  const [diffTitle, setDiffTitle] = useState('');

  // 1. Fetch configured projects
  const fetchProjects = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/projects');
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error('Failed to load projects:', err);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const activeProject = projects[activeProjectIndex];

  // 2. Fetch Health Check
  const fetchHealth = async () => {
    if (!activeProject) return;
    setHealthLoading(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/health`);
      const data = await res.json();
      setHealthData(data);
    } catch (err) {
      console.error('Failed to poll health checks:', err);
    } finally {
      setHealthLoading(false);
    }
  };

  // 3. Fetch Git Data
  const fetchGit = async () => {
    if (!activeProject) return;
    setGitLoading(true);
    try {
      const statusRes = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/status`);
      const statusData = await statusRes.json();
      setGitStatus(statusData);

      const branchRes = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/branches`);
      const branchData = await branchRes.json();
      setGitBranches(branchData);
    } catch (err) {
      console.error('Failed to fetch Git status:', err);
    } finally {
      setGitLoading(false);
    }
  };

  // 4. Fetch Migrations Data
  const fetchMigrations = async () => {
    if (!activeProject) return;
    setMigrationsLoading(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/db/migrations`);
      const data = await res.json();
      setMigrations(data);
    } catch (err) {
      console.error('Failed to fetch migrations:', err);
    } finally {
      setMigrationsLoading(false);
    }
  };

  // Trigger content refreshes when project or tab changes
  useEffect(() => {
    if (activeProject) {
      if (activeTab === 'environments') fetchHealth();
      if (activeTab === 'git') fetchGit();
      if (activeTab === 'migrations') fetchMigrations();
    }
  }, [activeProjectIndex, activeTab, projects]);

  const handleCheckoutBranch = async (branchName: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branch: branchName })
      });
      if (res.ok) {
        fetchGit();
      } else {
        const err = await res.json();
        alert(`Checkout failed: ${err.error}`);
      }
    } catch (err) {
      alert('Network error during checkout');
    }
  };

  const handleViewDiff = async (fromBranch: string, toBranch: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/diff?from=${fromBranch}&to=${toBranch}`);
      const data = await res.json();
      setDiffContent(data.diff || 'No differences detected.');
      setDiffTitle(`Diff comparison: ${fromBranch} vs ${toBranch}`);
      setShowDiffModal(true);
    } catch (err) {
      alert('Failed to get Git diff details');
    }
  };

  const handleApplyMigration = async (migrationId: string, envName: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/db/migrations/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ migrationId, environment: envName })
      });
      if (res.ok) {
        fetchMigrations();
      } else {
        const err = await res.json();
        alert(`Failed to apply migration: ${err.error}`);
      }
    } catch (err) {
      alert('Network error applying migration');
    }
  };

  const handleRegisterProject = async (projectData: any) => {
    try {
      const res = await fetch('http://localhost:5000/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectData)
      });
      if (res.ok) {
        await fetchProjects();
        setActiveProjectIndex(projects.length); // switch to new project
      }
    } catch (err) {
      alert('Network error registering project');
    }
  };

  return (
    <div className="dashboard-grid">
      <Sidebar
        projects={projects}
        activeProjectIndex={activeProjectIndex}
        setActiveProjectIndex={setActiveProjectIndex}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onAddProjectClick={() => setActiveTab('settings')}
      />

      <main style={{ overflowY: 'auto', height: '100vh' }}>
        {activeTab === 'environments' && (
          <Dashboard
            project={activeProject}
            healthData={healthData}
            loading={healthLoading}
            onRefresh={fetchHealth}
          />
        )}

        {activeTab === 'git' && (
          <GitPipeline
            project={activeProject}
            branches={gitBranches}
            loading={gitLoading}
            gitStatus={gitStatus}
            onRefresh={fetchGit}
            onCheckout={handleCheckoutBranch}
            onViewDiff={handleViewDiff}
          />
        )}

        {activeTab === 'migrations' && (
          <MigrationsMatrix
            project={activeProject}
            migrations={migrations}
            loading={migrationsLoading}
            onRefresh={fetchMigrations}
            onApplyMigration={handleApplyMigration}
          />
        )}

        {activeTab === 'settings' && (
          <ProjectSettings
            project={activeProject}
            onAddProject={handleRegisterProject}
            onRefresh={fetchProjects}
          />
        )}
      </main>

      {/* Diff comparison modal */}
      {showDiffModal && (
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>{diffTitle}</h3>
              <button onClick={() => setShowDiffModal(false)} style={styles.closeBtn}>×</button>
            </div>
            <pre style={styles.diffPre}>
              {diffContent}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    background: 'rgba(0,0,0,0.6)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  modalContent: {
    width: '80%',
    maxWidth: '900px',
    maxHeight: '80vh',
    display: 'flex',
    flexDirection: 'column',
    padding: '24px',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid var(--border-color)',
    paddingBottom: '12px',
    marginBottom: '16px',
  },
  modalTitle: {
    fontSize: '1.1rem',
    fontWeight: 600,
  },
  closeBtn: {
    background: 'transparent',
    border: 'none',
    color: 'var(--text-muted)',
    fontSize: '2rem',
    cursor: 'pointer',
    lineHeight: '1',
  },
  diffPre: {
    background: 'var(--bg-darker)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    padding: '16px',
    color: '#34d399', // bright green for diffs
    fontFamily: 'var(--font-mono)',
    fontSize: '0.85rem',
    overflowY: 'auto',
    flexGrow: 1,
    whiteSpace: 'pre-wrap',
  },
};

export default App;
