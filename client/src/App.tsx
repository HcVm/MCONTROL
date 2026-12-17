import { useState, useEffect, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { GitPipeline } from './components/GitPipeline';
import { MigrationsMatrix } from './components/MigrationsMatrix';
import { ProjectSettings } from './components/ProjectSettings';
import { Initializr } from './components/Initializr';
import { EnvEditor } from './components/EnvEditor';
import { ScriptRunner } from './components/ScriptRunner';
import { DbExplorer } from './components/DbExplorer';
import { DependencyManager } from './components/DependencyManager';
import { DockerCockpit } from './components/DockerCockpit';
import { WebhookDispatcher } from './components/WebhookDispatcher';
import { UnifiedLogsStreamer } from './components/UnifiedLogsStreamer';
import { BlueprintManual } from './components/BlueprintManual';

import { demoRequest } from './demo';

const originalFetch = window.fetch;
window.fetch = async (input, init) => {
  if (import.meta.env.VITE_DEMO === '1') return demoRequest(input, init);
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin !== 'http://localhost:5000' || !url.pathname.startsWith('/api/')) {
    return originalFetch(input, init);
  }
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  const token = localStorage.getItem('mc_access_token');
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await originalFetch(input, { ...init, headers });
  if (response.status === 401 || response.status === 403) {
    window.dispatchEvent(new Event('mc_unauthorized'));
  }
  return response;
};

interface Project {
  projectName: string;
  gitRepoPath: string;
  migrationsPath: string;
  environments: Record<string, any>;
}

function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginToken, setLoginToken] = useState('');
  const [activeProjectIndex, setActiveProjectIndex] = useState(0);
  const [connection, setConnection] = useState<'pending' | 'online' | 'offline'>('pending');
  const healthRequest = useRef<AbortController | null>(null);
  const [activeTab, setActiveTab] = useState('environments');
  
  // Loaded state metrics
  const [healthData, setHealthData] = useState<Record<string, any> | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  
  const [gitBranches, setGitBranches] = useState<any[]>([]);
  const [gitStatus, setGitStatus] = useState<any>(null);
  const [gitPulls, setGitPulls] = useState<any[]>([]);
  const [commitLogs, setCommitLogs] = useState<any[]>([]);
  const [gitLoading, setGitLoading] = useState(false);
  
  const [migrations, setMigrations] = useState<any[]>([]);
  const [migrationsLoading, setMigrationsLoading] = useState(false);

  // Diff Modal states
  const [showDiffModal, setShowDiffModal] = useState(false);
  const [diffContent, setDiffContent] = useState('');
  const [diffTitle, setDiffTitle] = useState('');
  const [diffFilePath, setDiffFilePath] = useState<string>('');
  const [selectedDiffLines, setSelectedDiffLines] = useState<number[]>([]);

  // 1. Fetch configured projects
  const fetchProjects = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/projects');
      if (!res.ok) throw new Error(res.statusText);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('Invalid project list');
      setProjects(data);
      setConnection('online');
    } catch (err) {
      setConnection('offline');
      console.error('Failed to load projects:', err);
    }
  };

  useEffect(() => {
    fetchProjects();

    const handleUnauthorized = () => {
      setShowLoginModal(true);
    };
    window.addEventListener('mc_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('mc_unauthorized', handleUnauthorized);
  }, []);

  const activeProject = projects[activeProjectIndex];

  // 2. Fetch Health Check
  const fetchHealth = async () => {
    if (!activeProject) return;
    healthRequest.current?.abort();
    const controller = new AbortController();
    healthRequest.current = controller;
    setHealthLoading(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/health`, { signal: controller.signal });
      if (!res.ok) throw new Error(res.statusText);
      const data = await res.json();
      if (!controller.signal.aborted) setHealthData(data);
    } catch {
      if (!controller.signal.aborted) setHealthData(null);
    } finally {
      if (!controller.signal.aborted) setHealthLoading(false);
    }
  };

  const gitProject = useRef(-1);
  const gitRequest = useRef<AbortController | null>(null);
  const [gitError,setGitError] = useState('');
  const fetchGit = async () => {
    if (!activeProject || activeProjectIndex!==gitProject.current) return;
    gitRequest.current?.abort();
    const controller = new AbortController();
    gitRequest.current = controller;
    const {signal} = controller;
    setGitLoading(true);
    setGitError('');
    try {
      const results = await Promise.allSettled(['status','branches','pulls','log?limit=15'].map(async path=>{
        const response = await fetch('http://localhost:5000/api/projects/'+activeProjectIndex+'/git/'+path,{signal});
        const data = await response.json();
        if (!response.ok || data.error || (path!=='status' && !Array.isArray(data))) throw new Error(path);
        return data;
      }));
      if (signal.aborted) return;
      const [status,branches,pulls,logs] = results.map(r=>r.status==='fulfilled'?r.value:null);
      setGitStatus(status);
      setGitBranches(branches ?? []);
      setGitPulls(pulls ?? []);
      setCommitLogs(logs ?? []);
      const missing = ['status','branches','pull requests','history'].filter((_,i)=>results[i].status==='rejected');
      if (missing.length) setGitError('Could not load '+missing.join(', ')+'. Try refreshing.');
    } finally {
      if (!signal.aborted) setGitLoading(false);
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
      if (activeTab === 'environments') {
        setHealthData(null);
        fetchHealth();
      }
      if (activeTab === 'git') {
        gitProject.current = activeProjectIndex;
        setGitStatus(null); setGitBranches([]); setGitPulls([]); setCommitLogs([]);
        fetchGit();
      }
      if (activeTab === 'migrations') fetchMigrations();
    }
    return () => {gitProject.current=-1;healthRequest.current?.abort();gitRequest.current?.abort()};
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

  const handleCreateBranch = async (branchName: string, startPoint?: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/branches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: branchName, startPoint })
      });
      if (res.ok) {
        fetchGit();
      } else {
        const err = await res.json();
        alert(`Create branch failed: ${err.error}`);
      }
    } catch (err) {
      alert('Network error creating branch');
    }
  };

  const handleDeleteBranch = async (branchName: string) => {
    if (!confirm(`Are you sure you want to delete branch "${branchName}"?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/branches/${encodeURIComponent(branchName)}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        fetchGit();
      } else {
        const err = await res.json();
        alert(`Delete branch failed: ${err.error}`);
      }
    } catch (err) {
      alert('Network error deleting branch');
    }
  };

  const handlePushBranch = async (branchName: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branch: branchName })
      });
      if (res.ok) {
        alert(`Successfully pushed branch "${branchName}" to remote!`);
        fetchGit();
      } else {
        const err = await res.json();
        alert(`Push failed: ${err.error}`);
      }
    } catch (err) {
      alert('Network error during push');
    }
  };

  const handleFetchGit = async () => {
    if (import.meta.env.VITE_DEMO==='1') return fetchGit();
    if (!activeProject) return;
    setGitLoading(true);
    try {
      await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/fetch`, { method: 'POST' });
      await fetchGit();
    } catch (err) {
      console.error('Remote fetch failed:', err);
      await fetchGit();
    } finally {
      setGitLoading(false);
    }
  };

  const handleCommitBranch = async (message: string, files?: string[]) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, files })
      });
      if (res.ok) {
        await fetchGit();
      } else {
        const err = await res.json();
        throw new Error(err.error);
      }
    } catch (err: any) {
      alert(`Commit failed: ${err.message}`);
      throw err;
    }
  };

  const handlePullBranch = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/pull`, {
        method: 'POST'
      });
      if (res.ok) {
        await fetchGit();
      } else {
        const err = await res.json();
        throw new Error(err.error);
      }
    } catch (err: any) {
      alert(`Pull failed: ${err.message}`);
      throw err;
    }
  };

  const handleViewDiff = async (fromBranch: string, toBranch: string) => {
    try {
      setDiffFilePath('');
      setSelectedDiffLines([]);
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/diff?from=${fromBranch}&to=${toBranch}`);
      const data = await res.json();
      setDiffContent(data.diff || 'No differences detected.');
      setDiffTitle(`Workspace Diff: ${fromBranch} vs ${toBranch}`);
      setShowDiffModal(true);
    } catch (err) {
      alert('Failed to get Git diff details');
    }
  };

  const handleViewFileDiff = async (filePath: string) => {
    try {
      setDiffFilePath(filePath);
      setSelectedDiffLines([]);
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/file-diff?file=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      setDiffContent(data.diff || 'No changes detected in this file.');
      setDiffTitle(`File Changes: ${filePath}`);
      setShowDiffModal(true);
    } catch (err) {
      alert('Failed to fetch file diff details.');
    }
  };

  const handleStageSelectedLines = async () => {
    if (!diffFilePath) return;
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/stage-lines`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filePath: diffFilePath,
          diffContent,
          selectedLineIndexes: selectedDiffLines
        })
      });
      if (res.ok) {
        alert('Selected lines staged successfully!');
        setShowDiffModal(false);
        fetchGit();
      } else {
        const err = await res.json();
        alert(`Staging failed: ${err.error}`);
      }
    } catch (err) {
      alert('Network error staging changes.');
    }
  };

  const handleViewMigrationCode = async (migrationId: string) => {
    try {
      setDiffFilePath('');
      setSelectedDiffLines([]);
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/db/migrations/${migrationId}/content`);
      const data = await res.json();
      setDiffContent(data.content || '/* Empty migration file */');
      setDiffTitle(`Migration File Preview: ${migrationId}`);
      setShowDiffModal(true);
    } catch (err) {
      alert('Failed to load migration script');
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

  const handleCreateMigration = async (description: string, templateType: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/db/migrations/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description, templateType })
      });
      if (res.ok) {
        await fetchMigrations();
      } else {
        const err = await res.json();
        throw new Error(err.error);
      }
    } catch (err: any) {
      alert(`Failed to create migration: ${err.message}`);
      throw err;
    }
  };

  const handleCloneProject = async (cloneData: any) => {
    try {
      const res = await fetch('http://localhost:5000/api/projects/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cloneData)
      });
      const data = await res.json();
      if (res.ok) {
        setProjects(data.configs);
        setActiveProjectIndex(data.configs.length - 1);
        setActiveTab('environments');
      } else {
        throw new Error(data.error);
      }
    } catch (err: any) {
      alert(`Cloning failed: ${err.message}`);
      throw err;
    }
  };

  const handleMergeBranch = async (branchName: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchName })
      });
      const data = await res.json();
      await fetchGit();
      return data;
    } catch (err: any) {
      alert(`Merge failed: ${err.message}`);
      return { success: false, conflicts: [], message: err.message };
    }
  };

  const handleResolveConflict = async (filePath: string, resolution: 'ours' | 'theirs' | string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${activeProjectIndex}/git/resolve-conflict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath, resolution })
      });
      if (res.ok) {
        await fetchGit();
      } else {
        const err = await res.json();
        alert(`Failed to resolve conflict: ${err.error}`);
      }
    } catch (err: any) {
      alert(`Error resolving conflict: ${err.message}`);
    }
  };

  const renderDiffContent = (content: string) => {
    if (!content) return null;
    const lines = content.split('\n');
    return lines.map((line, index) => {
      let lineStyle: React.CSSProperties = {
        padding: '2px 16px',
        margin: 0,
        fontFamily: 'var(--font-geist)',
        fontSize: '12px',
        whiteSpace: 'pre-wrap',
      };

      if (line.startsWith('+') && !line.startsWith('+++')) {
        lineStyle = {
          ...lineStyle,
          background: 'rgba(34, 197, 94, 0.12)',
          color: '#4ade80',
        };
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        lineStyle = {
          ...lineStyle,
          background: 'rgba(239, 68, 68, 0.12)',
          color: '#f87171',
        };
      } else if (line.startsWith('@@')) {
        lineStyle = {
          ...lineStyle,
          color: '#818cf8',
          background: 'rgba(129, 140, 248, 0.05)',
          fontWeight: 600,
        };
      } else if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('--- ') || line.startsWith('+++ ')) {
        lineStyle = {
          ...lineStyle,
          color: 'var(--color-smoke)',
          fontWeight: 500,
        };
      } else {
        lineStyle = {
          ...lineStyle,
          color: 'var(--color-bone)',
        };
      }

      const isChangeLine = (line.startsWith('+') && !line.startsWith('+++')) || (line.startsWith('-') && !line.startsWith('---'));

      return (
        <div key={index} style={{ ...lineStyle, display: 'flex', alignItems: 'center' }}>
          {diffFilePath && isChangeLine && (
            <input
              type="checkbox"
              checked={selectedDiffLines.includes(index)}
              onChange={(e) => {
                if (e.target.checked) {
                  setSelectedDiffLines(prev => [...prev, index]);
                } else {
                  setSelectedDiffLines(prev => prev.filter(idx => idx !== index));
                }
              }}
              style={{ marginRight: '10px', cursor: 'pointer' }}
            />
          )}
          <span>{line || ' '}</span>
        </div>
      );
    });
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

      <main className="workspace" key={activeTab + ':' + activeProjectIndex}>
        {!activeProject && !['settings', 'initializr', 'blueprint', 'docker'].includes(activeTab) ? (
          <div className="empty-workspace" role="status">
            {connection === 'pending' && <p>Loading projects…</p>}
            {connection === 'offline' && <>
              <h2>Server unavailable</h2>
              <p>Start the MCONTROL server on port 5000 to load your workspace.</p>
              <button className="btn btn-primary" onClick={() => { setConnection('pending'); fetchProjects(); }}>Retry connection</button>
            </>}
            {connection === 'online' && <>
              <h2>Set up your workspace</h2>
              <button className="btn btn-primary" onClick={() => setActiveTab('settings')}>Add project</button>
            </>}
          </div>
        ) : <>
        {activeTab === 'environments' && (
          <Dashboard
            projectIndex={activeProjectIndex}
            onNavigate={setActiveTab}
            project={activeProject}
            healthData={healthData}
            loading={healthLoading}
            onRefresh={fetchHealth}
          />
        )}

        {activeTab === 'git' && (
          <>
          {gitError && <p role="alert">{gitError}</p>}
          <GitPipeline
            projectIndex={activeProjectIndex}
            branches={gitBranches}
            pullRequests={gitPulls}
            loading={gitLoading}
            gitStatus={gitStatus}
            commitLogs={commitLogs}
            onRefresh={handleFetchGit}
            onCheckout={handleCheckoutBranch}
            onViewDiff={handleViewDiff}
            onCreateBranch={handleCreateBranch}
            onDeleteBranch={handleDeleteBranch}
            onPushBranch={handlePushBranch}
            onPullBranch={handlePullBranch}
            onCommit={handleCommitBranch}
            onViewFileDiff={handleViewFileDiff}
            onMergeBranch={handleMergeBranch}
            onResolveConflict={handleResolveConflict}
          /></>
        )}

        {activeTab === 'dbexplorer' && activeProject && (
          <DbExplorer
            projectIndex={activeProjectIndex}
            project={activeProject}
          />
        )}

        {activeTab === 'packages' && activeProject && (
          <DependencyManager
            projectIndex={activeProjectIndex}
            project={activeProject}
          />
        )}

        {activeTab === 'docker' && (
          <DockerCockpit />
        )}

        {activeTab === 'webhooks' && (
          <WebhookDispatcher projectIndex={activeProjectIndex} />
        )}

        {activeTab === 'unifiedlogs' && (
          <UnifiedLogsStreamer projectIndex={activeProjectIndex} />
        )}

        {activeTab === 'env' && activeProject && (
          <EnvEditor
            projectIndex={activeProjectIndex}
          />
        )}

        {activeTab === 'tasks' && activeProject && (
          <ScriptRunner
            projectIndex={activeProjectIndex}
          />
        )}

        {activeTab === 'migrations' && (
          <MigrationsMatrix
            project={activeProject}
            migrations={migrations}
            loading={migrationsLoading}
            onRefresh={fetchMigrations}
            onApplyMigration={handleApplyMigration}
            onViewCode={handleViewMigrationCode}
            onCreateMigration={handleCreateMigration}
          />
        )}

        {activeTab === 'settings' && (
          <ProjectSettings
            project={activeProject}
            onAddProject={handleRegisterProject}
            onCloneProject={handleCloneProject}
          />
        )}

        {activeTab === 'initializr' && (
          <Initializr
            onProjectGenerated={fetchProjects}
          />
        )}

        {activeTab === 'blueprint' && (
          <BlueprintManual />
        )}
        </>}
      </main>

      {/* Diff comparison modal */}
      {showDiffModal && (
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>{diffTitle}</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {diffFilePath && (
                  <button
                    onClick={handleStageSelectedLines}
                    disabled={selectedDiffLines.length === 0}
                    className="btn btn-primary"
                    style={{ padding: '6px 14px', fontSize: '12px', borderRadius: 'var(--radius-pill)' }}
                  >
                    📥 Stage Selected Lines ({selectedDiffLines.length})
                  </button>
                )}
                <button onClick={() => setShowDiffModal(false)} style={styles.closeBtn}>×</button>
              </div>
            </div>
            <pre style={{ ...styles.diffPre, padding: '8px 0', background: 'rgba(10, 10, 10, 0.95)' }}>
              {renderDiffContent(diffContent)}
            </pre>
          </div>
        </div>
      )}

      {/* Visual Access Gateway (Login Overlay) */}
      {showLoginModal && (
        <div style={styles.modalOverlay}>
          <div className="glass-panel" style={{ padding: '32px', width: '360px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center' }}>
            <h3 style={{ ...styles.modalTitle, margin: 0 }}>Mission Control Locked</h3>
            <p style={{ fontSize: '13px', color: 'var(--color-smoke)', margin: 0 }}>
              This server is running in secure remote access mode. Please enter the Bearer Access Token to unlock this cockpit.
            </p>
            <input
              type="password"
              placeholder="Enter access token..."
              value={loginToken}
              onChange={(e) => setLoginToken(e.target.value)}
              style={{
                background: 'var(--color-void)',
                border: '1px solid rgba(229, 229, 229, 0.08)',
                borderRadius: '8px',
                padding: '10px 14px',
                color: 'var(--color-bone)',
                fontFamily: 'var(--font-geist)',
                fontSize: '14px',
                textAlign: 'center',
                outline: 'none',
                width: '80%'
              }}
            />
            <button
              onClick={() => {
                localStorage.setItem('mc_access_token', loginToken);
                setShowLoginModal(false);
                window.location.reload();
              }}
              className="btn btn-primary"
              style={{ padding: '10px 20px', fontSize: '14px', borderRadius: 'var(--radius-pill)' }}
            >
              🔓 Unlock Cockpit
            </button>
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
    background: 'rgba(10, 10, 10, 0.6)', // void overlay
    backdropFilter: 'blur(8px)',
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
    background: 'rgba(29, 29, 29, 0.85)',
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
  diffPre: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.06)',
    borderRadius: '8px',
    padding: '16px',
    color: '#34d399', // clean terminal green
    fontFamily: 'var(--font-geist)',
    fontSize: '14px',
    overflowY: 'auto',
    flexGrow: 1,
    whiteSpace: 'pre-wrap',
  },
};

export default App;
