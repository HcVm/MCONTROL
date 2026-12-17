import { tr } from '../language';
import { GitBranch } from 'lucide-react';
import React, { useState, useEffect } from 'react';

interface RemoteBranchMetadata {
  branchName: string;
  prNumber?: number;
  prUrl?: string;
  prStatus?: 'open' | 'merged' | 'closed';
  ciStatus?: 'success' | 'failed' | 'running' | 'none';
}

interface BranchInfo {
  name: string;
  isCurrent: boolean;
  ahead: number;
  behind: number;
  lastCommitHash: string;
  lastCommitMessage: string;
  lastCommitAuthor: string;
  lastCommitDate: string;
  remoteMeta?: RemoteBranchMetadata;
}

interface PullRequestInfo {
  number: number;
  title: string;
  url: string;
  sourceBranch: string;
  targetBranch: string;
  authorName: string;
  authorAvatar?: string;
  createdAt: string;
  ciStatus: 'success' | 'failed' | 'running' | 'none';
}

interface GitPipelineProps {
  projectIndex: number;
  branches: BranchInfo[];
  pullRequests: PullRequestInfo[];
  loading: boolean;
  gitStatus: any;
  commitLogs: any[];
  onRefresh: () => void;
  onCheckout: (branchName: string) => Promise<void>;
  onViewDiff: (from: string, to: string) => void;
  onCreateBranch?: (name: string, startPoint?: string) => Promise<void>;
  onDeleteBranch?: (name: string) => Promise<void>;
  onPushBranch?: (name: string) => Promise<void>;
  onPullBranch?: () => Promise<void>;
  onCommit?: (message: string, files?: string[]) => Promise<void>;
  onViewFileDiff?: (filePath: string) => void;
  onMergeBranch?: (branchName: string) => Promise<{ success: boolean; conflicts: string[]; message?: string }>;
  onResolveConflict?: (filePath: string, resolution: 'ours' | 'theirs' | string) => Promise<void>;
}

export const GitPipeline: React.FC<GitPipelineProps> = ({
  projectIndex,
  branches,
  pullRequests,
  loading,
  gitStatus,
  commitLogs,
  onRefresh,
  onCheckout,
  onViewDiff,
  onCreateBranch,
  onDeleteBranch,
  onPushBranch,
  onPullBranch,
  onCommit,
  onViewFileDiff,
  onMergeBranch,
  onResolveConflict,
}) => {
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [newBranchName, setNewBranchName] = useState('');
  const [startPointBranch, setStartPointBranch] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  // Staging / Commit states
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [commitMessage, setCommitMessage] = useState('');
  const [committing, setCommitting] = useState(false);
  const [pulling, setPulling] = useState(false);

  // Conflict Resolver HUD states
  const [mergingBranch, setMergingBranch] = useState<string | null>(null);
  const [showCustomResolveModal, setShowCustomResolveModal] = useState(false);
  const [customResolveFile, setCustomResolveFile] = useState('');
  const [customResolveContent, setCustomResolveContent] = useState('');
  const [loadingCustomResolve, setLoadingCustomResolve] = useState(false);

  const handleMerge = async (branchName: string) => {
    if (!onMergeBranch) return;
    setMergingBranch(branchName);
    try {
      const res = await onMergeBranch(branchName);
      if (res.success) {
        alert(`${tr("Successfully merged ")}${branchName}${tr(" into current branch!")}`);
      } else {
        if (res.conflicts && res.conflicts.length > 0) {
          alert(tr(`Merge conflict occurred. Please resolve conflicts in the Conflict Resolver HUD.`));
        } else {
          alert(`${tr("Merge failed: ")}${res.message}`);
        }
      }
    } finally {
      setMergingBranch(null);
    }
  };

  const handleResolve = async (filePath: string, resolution: 'ours' | 'theirs' | string) => {
    if (!onResolveConflict) return;
    try {
      await onResolveConflict(filePath, resolution);
    } catch (err) {
      alert(tr('Failed to resolve conflict.'));
    }
  };

  const handleStartCustomResolve = async (filePath: string) => {
    setCustomResolveFile(filePath);
    setLoadingCustomResolve(true);
    setShowCustomResolveModal(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/file-content?file=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      if (res.ok) {
        setCustomResolveContent(data.content || '');
      } else {
        alert(data.error || tr('Failed to fetch conflicted file content.'));
      }
    } catch {
      alert(tr('Network error fetching conflicted file.'));
    } finally {
      setLoadingCustomResolve(false);
    }
  };

  const handleSaveCustomResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onResolveConflict) return;
    try {
      await onResolveConflict(customResolveFile, customResolveContent);
      setShowCustomResolveModal(false);
      setCustomResolveFile('');
      setCustomResolveContent('');
    } catch (err) {
      alert(tr('Failed to resolve custom conflict.'));
    }
  };

  const handleRevert = async (hash: string) => {
    if (!confirm(`${tr("Are you sure you want to revert commit ")}${hash.substring(0, 7)}?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/revert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash })
      });
      if (res.ok) {
        alert(tr('Reverted successfully!'));
        onRefresh();
      } else {
        const data = await res.json();
        alert(`${tr("Failed to revert: ")}${data.error}`);
      }
    } catch {
      alert(tr('Network error reverting commit.'));
    }
  };

  const handleReset = async (hash: string, mode: 'soft' | 'hard') => {
    if (mode === 'hard') {
      if (!confirm(`${tr("WARNING: Hard resetting to ")}${hash.substring(0, 7)}${tr(" will delete all uncommitted changes and newer commits. Are you absolutely sure?")}`)) {
        return;
      }
    } else {
      if (!confirm(`${tr("Are you sure you want to soft reset to commit ")}${hash.substring(0, 7)}?`)) return;
    }

    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash, mode })
      });
      if (res.ok) {
        alert(tr('Reset successfully!'));
        onRefresh();
      } else {
        const data = await res.json();
        alert(`${tr("Failed to reset: ")}${data.error}`);
      }
    } catch {
      alert(tr('Network error resetting commit.'));
    }
  };

  // Stash states
  const [stashes, setStashes] = useState<Array<{ index: number; description: string }>>([]);
  const [stashMessage, setStashMessage] = useState('');

  // Tag states
  const [tags, setTags] = useState<Array<{ name: string; message: string }>>([]);
  const [tagName, setTagName] = useState('');
  const [tagMessage, setTagMessage] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);

  // Submodule states
  const [submodules, setSubmodules] = useState<Array<{ path: string; commitHash: string; status: string }>>([]);
  const [updatingSubmodules, setUpdatingSubmodules] = useState(false);
  const [syncingSubmodules, setSyncingSubmodules] = useState(false);

  const fetchStashes = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/stash`);
      if (res.ok) {
        const data = await res.json();
        setStashes(data.stashes || []);
      }
    } catch {
      // ignore
    }
  };

  const fetchTags = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/tags`);
      if (res.ok) {
        const data = await res.json();
        setTags(data.tags || []);
      }
    } catch {
      // ignore
    }
  };

  const fetchSubmodules = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/submodules`);
      if (res.ok) {
        const data = await res.json();
        setSubmodules(data.submodules || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchStashes();
    fetchTags();
    fetchSubmodules();
  }, [projectIndex, gitStatus]);

  const handleUpdateSubmodules = async () => {
    setUpdatingSubmodules(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/submodules/update`, {
        method: 'POST'
      });
      if (res.ok) {
        alert(tr('Submodules successfully initialized/updated!'));
        fetchSubmodules();
      } else {
        const err = await res.json();
        alert(`${tr("Failed to update submodules: ")}${err.error || tr('Unknown error')}`);
      }
    } catch {
      alert(tr('Network error updating submodules.'));
    } finally {
      setUpdatingSubmodules(false);
    }
  };

  const handleSyncSubmodules = async () => {
    setSyncingSubmodules(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/submodules/sync`, {
        method: 'POST'
      });
      if (res.ok) {
        alert(tr('Submodules successfully synced!'));
        fetchSubmodules();
      } else {
        const err = await res.json();
        alert(`${tr("Failed to sync submodules: ")}${err.error || tr('Unknown error')}`);
      }
    } catch {
      alert(tr('Network error syncing submodules.'));
    } finally {
      setSyncingSubmodules(false);
    }
  };

  const handlePushStash = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/stash/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: stashMessage })
      });
      if (res.ok) {
        setStashMessage('');
        onRefresh();
        fetchStashes();
      } else {
        const err = await res.json();
        alert(`${tr("Failed to stash: ")}${err.error}`);
      }
    } catch {
      alert(tr('Network error stashing work.'));
    }
  };

  const handlePopStash = async (index: number) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/stash/pop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index })
      });
      if (res.ok) {
        onRefresh();
        fetchStashes();
      } else {
        const err = await res.json();
        alert(`${tr("Failed to pop stash: ")}${err.error}`);
      }
    } catch {
      alert(tr('Network error popping stash.'));
    }
  };

  const handleDropStash = async (index: number) => {
    if (!confirm(`${tr("Are you sure you want to drop stash@{")}${index}}?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/stash/drop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index })
      });
      if (res.ok) {
        fetchStashes();
      } else {
        const err = await res.json();
        alert(`${tr("Failed to drop stash: ")}${err.error}`);
      }
    } catch {
      alert(tr('Network error dropping stash.'));
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim() || !tagMessage.trim()) return;
    setCreatingTag(true);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/tags/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tagName, message: tagMessage })
      });
      if (res.ok) {
        setTagName('');
        setTagMessage('');
        fetchTags();
      } else {
        const err = await res.json();
        alert(`${tr("Failed to create tag: ")}${err.error}`);
      }
    } catch {
      alert(tr('Network error creating version tag.'));
    } finally {
      setCreatingTag(false);
    }
  };

  const handlePushTag = async (name: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/git/tags/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        alert(`${tr("Successfully pushed tag ")}${name}${tr(" to remote!")}`);
      } else {
        const err = await res.json();
        alert(`${tr("Failed to push tag: ")}${err.error}`);
      }
    } catch {
      alert(tr('Network error pushing version tag.'));
    }
  };

  // Sync selected files when status changes
  useEffect(() => {
    if (gitStatus) {
      const allFiles = [...(gitStatus.modifiedFiles || []), ...(gitStatus.createdFiles || [])];
      setSelectedFiles(allFiles); // default select all
    } else {
      setSelectedFiles([]);
    }
  }, [gitStatus]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName || !onCreateBranch) return;
    setCreateLoading(true);
    try {
      await onCreateBranch(newBranchName, startPointBranch || undefined);
      setNewBranchName('');
      setStartPointBranch('');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleCheckout = async (name: string) => {
    setCheckoutLoading(name);
    try {
      await onCheckout(name);
    } finally {
      setCheckoutLoading(null);
    }
  };

  const handleFileToggle = (file: string) => {
    setSelectedFiles(prev =>
      prev.includes(file) ? prev.filter(f => f !== file) : [...prev, file]
    );
  };

  const handleSelectAllToggle = () => {
    if (!gitStatus) return;
    const allFiles = [...(gitStatus.modifiedFiles || []), ...(gitStatus.createdFiles || [])];
    if (selectedFiles.length === allFiles.length) {
      setSelectedFiles([]);
    } else {
      setSelectedFiles(allFiles);
    }
  };

  const handleCommitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMessage.trim() || !onCommit) return;
    setCommitting(true);
    try {
      await onCommit(commitMessage, selectedFiles);
      setCommitMessage('');
      alert(tr('Successfully committed!'));
      onRefresh();
    } catch (err) {
      alert(tr('Commit failed'));
    } finally {
      setCommitting(false);
    }
  };

  const handlePullClick = async () => {
    if (!onPullBranch) return;
    setPulling(true);
    try {
      await onPullBranch();
      alert(tr('Workspace pulled successfully!'));
      onRefresh();
    } catch (err) {
      alert(tr('Pull failed'));
    } finally {
      setPulling(false);
    }
  };

  const activeBranch = branches.find((b) => b.isCurrent);
  const otherBranches = branches.filter((b) => !b.isCurrent);

  const renderCIIndicator = (ciStatus?: string) => {
    switch (ciStatus) {
      case 'success':
        return (
          <span className="badge badge-success" title={tr("CI/CD Passed")}>
            <span className="badge-dot" /> {tr("Passed")}
          </span>
        );
      case 'failed':
        return (
          <span className="badge badge-error" title={tr("CI/CD Failed")}>
            <span className="badge-dot" /> {tr("Failed")}
          </span>
        );
      case 'running':
        return (
          <span className="badge badge-warning" title={tr("CI/CD Building")}>
            <span className="badge-dot" style={{ animation: 'pulse 1.5s infinite' }} /> {tr("Running")}
          </span>
        );
      default:
        return null;
    }
  };

  const allStatusFiles = gitStatus ? [...(gitStatus.modifiedFiles || []), ...(gitStatus.createdFiles || [])] : [];

  const [section,setSection] = useState('Changes');
  const [search,setSearch] = useState('');
  const demo = import.meta.env.VITE_DEMO === '1';
  const matches = (text:string)=>text.toLowerCase().includes(search.trim().toLowerCase());
  const commits = commitLogs.filter(log=>matches([log.hash,log.message,log.author_name].join(' ')));
  const filteredBranches = otherBranches.filter(branch=>matches(branch.name));

  return (
    <div className="overview tools git-tool">
      <header className="overview-title">
        <div><div className="project-line">{activeBranch?.name || tr('Repository')} · {allStatusFiles.length} {tr("changed")}</div><h1>{tr("Git Pipeline")}</h1></div>
        <div className="tool-actions">
          {onPullBranch && !demo && <button onClick={handlePullClick} className="btn btn-secondary" disabled={pulling || loading}>{pulling?tr('Pulling…'):tr('Pull remote')}</button>}
          <button className="btn btn-secondary" disabled={loading} onClick={()=>{onRefresh();fetchStashes();fetchTags();fetchSubmodules()}}>{loading?tr('Refreshing…'):tr('Refresh')}</button>
        </div>
      </header>
      <nav className="tool-tabs" aria-label={tr("Git views")}>
        {['Changes','Branches','Stashes & tags'].map(tab=><button key={tab} aria-pressed={section===tab} onClick={()=>{setSearch('');setSection(tab)}}>{tr(tab)}</button>)}
      </nav>
      {section==='Changes' && <div style={styles.layoutGrid}>
        <div className="git-stack">
          {/* Active Checkout Branch Panel */}
          {activeBranch && (
            <div className="glass-panel" style={styles.activeBranchCard}>
              <div style={styles.activeHeader}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span className="badge badge-info">
                    <span className="badge-dot" /> {tr("Active Branch")}
                  </span>
                  {!demo && onPushBranch && (
                    <button
                      onClick={() => onPushBranch(activeBranch.name)}
                      className="btn btn-secondary"
                      style={{ height: '24px', padding: '0 10px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      {tr("Push to Remote")}
                    </button>
                  )}
                  {activeBranch.remoteMeta?.prNumber && activeBranch.remoteMeta?.prUrl && (
                    <a
                      href={activeBranch.remoteMeta.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="badge badge-info"
                      style={{ textDecoration: 'none' }}
                    >
                      PR #{activeBranch.remoteMeta.prNumber}
                    </a>
                  )}
                  {renderCIIndicator(activeBranch.remoteMeta?.ciStatus)}
                </div>
                <span style={styles.activeHash}>{activeBranch.lastCommitHash.substring(0, 7)}</span>
              </div>
              <h3 style={styles.activeBranchName}><GitBranch size={17}/> {activeBranch.name}</h3>

              <div style={styles.commitDetails}>
                <div style={styles.commitMsg}>"{activeBranch.lastCommitMessage}"</div>
                <div style={styles.commitMeta}>
                  {tr("Author:")} <strong>{activeBranch.lastCommitAuthor}</strong> • {new Date(activeBranch.lastCommitDate).toLocaleString(document.documentElement.lang)}
                </div>
              </div>
            </div>
          )}

          {/* Conflict Resolver HUD */}
          {gitStatus && gitStatus.conflictedFiles && gitStatus.conflictedFiles.length > 0 && (
            <div className="glass-panel" style={{ padding: '24px', border: '1px solid rgba(239, 68, 68, 0.2)', background: 'rgba(239, 68, 68, 0.02)', marginBottom: '24px' }}>
              <h3 style={{ ...styles.sectionHeading, marginTop: 0, color: '#f87171' }}>{tr("Merge Conflicts Detected")}</h3>
              <p style={{ fontSize: '13px', color: 'var(--color-smoke)', marginBottom: '16px' }}>
                {tr("Resolve conflicts in these files before you can commit changes:")}
              </p>
              <div style={styles.filesList}>
                {gitStatus.conflictedFiles.map((f: string) => (
                  <div key={f} style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', background: 'rgba(239,68,68,0.03)', border: '1px solid rgba(239,68,68,0.1)', borderRadius: '10px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '13px', color: 'var(--color-bone)', fontWeight: 500, wordBreak: 'break-all' }}>{f}</span>
                      <span style={{ fontSize: '11px', color: '#f87171', background: 'rgba(239,68,68,0.1)', padding: '2px 8px', borderRadius: '4px' }}>{tr("Conflicted")}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                      <button
                        type="button"
                        onClick={() => handleResolve(f, 'ours')}
                        className="btn btn-secondary"
                        style={{ height: '28px', fontSize: '12px', padding: '0 10px' }}
                      >
                        {tr("Keep Ours")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolve(f, 'theirs')}
                        className="btn btn-secondary"
                        style={{ height: '28px', fontSize: '12px', padding: '0 10px' }}
                      >
                        {tr("Keep Theirs")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartCustomResolve(f)}
                        className="btn btn-secondary"
                        style={{ height: '28px', fontSize: '12px', padding: '0 10px' }}
                      >
                        {tr("Edit Raw")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Commit Changes Panel */}
          {gitStatus && !gitStatus.isClean && (
            <div className="glass-panel" style={{ padding: '24px' }}>
              <h3 style={{ ...styles.sectionHeading, marginTop: 0 }}>{tr("Commit Changes")}</h3>
              <form onSubmit={handleCommitSubmit}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span style={{ fontSize: '13px', color: 'var(--color-smoke)' }}>
                    {tr("Select files to stage and commit:")}
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectAllToggle}
                    style={styles.textLinkBtn}
                  >
                    {selectedFiles.length === allStatusFiles.length ? tr('Deselect All') : tr('Select All')}
                  </button>
                </div>

                <div style={styles.filesList}>
                  {gitStatus.modifiedFiles.map((f: string) => (
                    <div key={f} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={styles.fileLabel}>
                        <input
                          type="checkbox"
                          checked={selectedFiles.includes(f)}
                          onChange={() => handleFileToggle(f)}
                          style={{ marginRight: '10px' }}
                        />
                        <span style={{ color: '#fb923c', marginRight: '6px' }}>M</span>
                        <span style={{ fontSize: '13px', color: 'var(--color-bone)', wordBreak: 'break-all' }}>{f}</span>
                      </label>
                      {onViewFileDiff && (
                        <button
                          type="button"
                          onClick={() => onViewFileDiff(f)}
                          style={styles.fileDiffBtn}
                          title={tr("View changes in this file")}
                        >
                          {tr("Diff")}
                        </button>
                      )}
                    </div>
                  ))}
                  {gitStatus.createdFiles.map((f: string) => (
                    <div key={f} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={styles.fileLabel}>
                        <input
                          type="checkbox"
                          checked={selectedFiles.includes(f)}
                          onChange={() => handleFileToggle(f)}
                          style={{ marginRight: '10px' }}
                        />
                        <span style={{ color: '#4ade80', marginRight: '6px' }}>A</span>
                        <span style={{ fontSize: '13px', color: 'var(--color-bone)', wordBreak: 'break-all' }}>{f}</span>
                      </label>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: '16px' }}>
                  <input
                    type="text"
                    placeholder={tr("Enter commit message...")}
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    required
                    style={styles.commitInput}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={committing || selectedFiles.length === 0 || !commitMessage.trim()}
                  style={{ width: '100%', marginTop: '12px', padding: '10px' }}
                >
                  {committing ? tr('Committing...') : `${tr("Commit ")}${selectedFiles.length}${tr(" Selected Files")}`}
                </button>
              </form>
            </div>
          )}
          {gitStatus?.isClean && <p>{tr("Working tree clean")}</p>}
        </div>
        <div className="git-stack">
          {/* Commit Logs Timeline */}
          <div className="glass-panel" style={{ padding: '24px' }}>
            <h3 style={{ ...styles.sectionHeading, marginTop: 0 }}>{tr("Recent commits")}</h3>
            <input type="search" aria-label={tr("Search commits")} placeholder={tr("Message, author or hash")} value={search} onChange={e=>setSearch(e.target.value)}/>
            <div style={styles.logTimeline}>
              {commits.length > 0 ? (
                commits.map((log) => (
                  <div key={log.hash} style={styles.logItem}>
                    <div style={styles.logDot} />
                    <div style={styles.logContent}>
                      <div style={styles.logHeaderRow}>
                        <span style={styles.logHash}>{log.hash.substring(0, 7)}</span>
                        <span style={styles.logDate}>{new Date(log.date).toLocaleDateString(document.documentElement.lang)}</span>
                      </div>
                      <div style={styles.logMessage}>{log.message}</div>
                      <div style={styles.logAuthor}>{tr("by")} {log.author_name}</div>
                      {!demo && <details><summary>{tr("Commit actions")}</summary>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                        <button
                          onClick={() => handleRevert(log.hash)}
                          className="btn btn-secondary"
                          style={{ padding: '2px 8px', fontSize: '11px', height: '22px' }}
                          title={tr("Create a new commit that reverts this commit's changes")}
                        >
                          {tr("Revert")}
                        </button>
                        <button
                          onClick={() => handleReset(log.hash, 'soft')}
                          className="btn btn-secondary"
                          style={{ padding: '2px 8px', fontSize: '11px', height: '22px' }}
                          title={tr("Keep changes, reset commit index here")}
                        >
                          {tr("Soft Reset")}
                        </button>
                        <button
                          onClick={() => handleReset(log.hash, 'hard')}
                          className="btn btn-secondary"
                          style={{ padding: '2px 8px', fontSize: '11px', height: '22px', color: '#ff4d4d' }}
                          title={tr("Discard all changes since this commit (Warning: Destructive!)")}
                        >
                          {tr("Hard Reset")}
                        </button>
                      </div>
                      </details>}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ color: 'var(--color-smoke)', fontSize: '13px', fontStyle: 'italic' }}>
                  {tr("No matching commits.")}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>}
      {section==='Branches' && <div style={styles.layoutGrid}>
        <div className="git-stack">
          {/* Create Branch Panel */}
          {onCreateBranch && (
            <form onSubmit={handleCreate} className="glass-panel" style={{ padding: '24px' }}>
              <h4 style={{ margin: '0 0 16px 0', fontSize: '15px', color: 'var(--color-paper)', fontFamily: 'var(--font-geist)', fontWeight: 500 }}>{tr("Create New Local Branch")}</h4>
              <div style={{ display: 'flex', gap: '12px', flexDirection: 'column' }}>
                <input
                  type="text"
                  placeholder={tr("Branch name (e.g. feature/my-feat)")}
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  required
                  style={styles.createBranchInput}
                />
                <select
                  value={startPointBranch}
                  onChange={(e) => setStartPointBranch(e.target.value)}
                  style={styles.createBranchSelect}
                >
                  <option value="">{tr("Start from Current Branch")}</option>
                  {branches.map(b => (
                    <option key={b.name} value={b.name}>{tr("Start from:")} {b.name}</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary" disabled={createLoading} style={{ padding: '10px', fontSize: '14px' }}>
                  {createLoading ? tr('Creating...') : tr('Create & Checkout')}
                </button>
              </div>
            </form>
          )}
          {/* Pull Requests Viewer Widget */}
          {pullRequests && pullRequests.length > 0 && (
            <div>
              <h3 style={styles.sectionHeading}>{tr("Open Pull Requests (")}{pullRequests.length})</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {pullRequests.map((pr) => (
                  <div key={pr.number} className="glass-panel" style={styles.prCard}>
                    <div style={styles.prHeader}>
                      {pr.authorAvatar && (
                        <img src={pr.authorAvatar} alt={pr.authorName} style={styles.avatar} />
                      )}
                      <div style={styles.prTitleBlock}>
                        <a href={pr.url} target="_blank" rel="noreferrer" style={styles.prLinkTitle}>
                          #{pr.number} {pr.title}
                        </a>
                        <span style={styles.prSubMeta}>
                          {tr("by")} <strong>{pr.authorName}</strong> • {new Date(pr.createdAt).toLocaleDateString(document.documentElement.lang)}
                        </span>
                      </div>
                    </div>
                    <div style={styles.prFlowBlock}>
                      <span style={styles.branchPill}>{pr.sourceBranch}</span>
                      <span style={{ color: 'var(--color-smoke)', fontSize: '13px' }}>→</span>
                      <span style={styles.branchPill}>{pr.targetBranch}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="git-stack">
          <input type="search" aria-label={tr("Search branches")} placeholder={tr("Find a branch")} value={search} onChange={e=>setSearch(e.target.value)}/>
          {/* Other Branches list & ahead/behind metrics */}
          <div>
            <h3 style={styles.sectionHeading}>{tr("Other Branches")}</h3>
            <div style={styles.branchList}>
              {filteredBranches.length > 0 ? (
                filteredBranches.map((branch) => {
                  const isAhead = branch.ahead > 0;
                  const isBehind = branch.behind > 0;

                  return (
                    <div key={branch.name} className="glass-panel" style={styles.branchCard}>
                      <div style={styles.branchHeader}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={styles.branchIcon}><GitBranch size={17}/></span>
                          <span style={styles.branchName}>{branch.name}</span>
                        </div>
                        <div style={styles.syncMetrics}>
                          <span
                            style={{
                              ...styles.syncMetric,
                              color: isAhead ? '#34d399' : 'var(--color-smoke)',
                            }}
                            title={tr("Commits ahead of main")}
                          >
                            ▲ {branch.ahead}
                          </span>
                          <span
                            style={{
                              ...styles.syncMetric,
                              color: isBehind ? '#f87171' : 'var(--color-smoke)',
                            }}
                            title={tr("Commits behind main")}
                          >
                            ▼ {branch.behind}
                          </span>
                        </div>
                      </div>

                      <div style={styles.branchMeta}>
                        <div style={styles.branchCommitMsg}>"{branch.lastCommitMessage}"</div>
                        <div style={styles.branchAuthor}>
                          {tr("By")} {branch.lastCommitAuthor} • {branch.lastCommitHash.substring(0, 7)}
                        </div>
                      </div>

                      <div style={styles.branchActions}>
                        <button
                          onClick={() => handleCheckout(branch.name)}
                          className="btn btn-secondary"
                          style={{ flexGrow: 1, height: '32px', fontSize: '13px', padding: 0 }}
                          disabled={checkoutLoading === branch.name}
                        >
                          {checkoutLoading === branch.name ? tr('Checking out...') : tr('Checkout')}
                        </button>
                        <button
                          onClick={() => onViewDiff(branch.name, activeBranch?.name || 'main')}
                          className="btn btn-secondary"
                          style={{ height: '32px', fontSize: '13px', padding: '0 12px' }}
                        >
                          {tr("Diff")}
                        </button>
                        {!demo && onMergeBranch && (
                          <button
                            onClick={() => handleMerge(branch.name)}
                            className="btn btn-secondary"
                            style={{ height: '32px', fontSize: '13px', padding: '0 12px' }}
                            disabled={checkoutLoading !== null || mergingBranch !== null}
                          >
                            {mergingBranch === branch.name ? tr('Merging...') : tr('Merge')}
                          </button>
                        )}
                        {!demo && onDeleteBranch && (
                          <button
                            onClick={() => onDeleteBranch(branch.name)}
                            className="btn btn-secondary"
                            style={{ height: '32px', fontSize: '13px', padding: '0 12px', color: '#f87171' }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div style={styles.emptyBranches}>{tr("No matching branches")}</div>
              )}
            </div>
          </div>
        </div>
      </div>}
      {section==='Stashes & tags' && <>
        {demo && <p>{tr("Read-only in this demo.")}</p>}
        <fieldset disabled={demo} style={{...styles.layoutGrid,border:0,padding:0,minWidth:0}}>
          <div className="git-stack">
          {/* Git Stash Panel */}
          <div className="glass-panel" style={{ padding: '24px' }}>
            <h3 style={{ ...styles.sectionHeading, marginTop: 0 }}>{tr("Git Stash Manager")}</h3>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder={tr("Stash message (optional)...")}
                value={stashMessage}
                onChange={(e) => setStashMessage(e.target.value)}
                style={styles.commitInput}
              />
              <button
                onClick={handlePushStash}
                className="btn btn-secondary"
                style={{ padding: '0 16px', fontSize: '13px', whiteSpace: 'nowrap' }}
              >
                {tr("Stash Work")}
              </button>
            </div>

            {stashes.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {stashes.map((s) => (
                  <div key={s.index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.03)', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ fontSize: '13px', color: 'var(--color-bone)', fontWeight: 500 }}>stash@&#123;{s.index}&#125;</span>
                      <span style={{ fontSize: '12px', color: 'var(--color-smoke)' }}>{s.description}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => handlePopStash(s.index)}
                        className="btn btn-secondary"
                        style={{ padding: '2px 8px', fontSize: '11px', height: '22px' }}
                        title={tr("Apply stashed changes and remove from stack")}
                      >
                        {tr("Pop")}
                      </button>
                      <button
                        onClick={() => handleDropStash(s.index)}
                        className="btn btn-secondary"
                        style={{ padding: '2px 8px', fontSize: '11px', height: '22px', color: '#ff4d4d' }}
                        title={tr("Delete this stash")}
                      >
                        {tr("Drop")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--color-smoke)', fontSize: '13px', fontStyle: 'italic' }}>
                {tr("No stashed workspaces.")}
              </div>
            )}
          </div>
          {/* Git Submodule Cockpit Panel */}
          <div className="glass-panel" style={{ padding: '24px', marginTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ ...styles.sectionHeading, margin: 0 }}>{tr("Git Submodules")}</h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={handleUpdateSubmodules}
                  disabled={updatingSubmodules}
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '12px' }}
                >
                  {updatingSubmodules ? tr('Initializing...') : tr('Init & Update')}
                </button>
                <button
                  onClick={handleSyncSubmodules}
                  disabled={syncingSubmodules}
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '12px' }}
                >
                  {syncingSubmodules ? tr('Syncing...') : tr('Sync')}
                </button>
              </div>
            </div>

            {submodules.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                {submodules.map((sub) => (
                  <div key={sub.path} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.03)', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ fontSize: '13px', color: 'var(--color-bone)', fontWeight: 600 }}>{sub.path}</span>
                      <span style={{ fontSize: '11px', color: 'var(--color-smoke)', fontFamily: 'var(--font-geist)' }}>{sub.commitHash.substring(0, 8)}</span>
                    </div>
                    <span style={{
                      fontSize: '11px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      textTransform: 'uppercase',
                      fontWeight: 600,
                      background: sub.status === 'active' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(234, 179, 8, 0.1)',
                      color: sub.status === 'active' ? '#22c55e' : '#eab308'
                    }}>
                      {sub.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--color-smoke)', fontSize: '13px', fontStyle: 'italic' }}>
                {tr("No nested submodules configured in this repository.")}
              </div>
            )}
          </div>
          </div>
          <div>
          {/* Git Tags Manager Panel */}
          <div className="glass-panel" style={{ padding: '24px', marginTop: '24px' }}>
            <h3 style={{ ...styles.sectionHeading, marginTop: 0 }}>{tr("Git Tags & Releases")}</h3>

            <form onSubmit={handleCreateTag} style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '12px' }}>
                <input
                  type="text"
                  placeholder={tr("Tag name (e.g. v1.0.0)...")}
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                  required
                  style={styles.commitInput}
                />
                <button
                  type="submit"
                  className="btn btn-secondary"
                  disabled={creatingTag || !tagName.trim()}
                  style={{ padding: '0 16px', fontSize: '13px', whiteSpace: 'nowrap' }}
                >
                  {creatingTag ? tr('Creating...') : tr('Create Tag')}
                </button>
              </div>
              <input
                type="text"
                placeholder={tr("Annotation message...")}
                value={tagMessage}
                onChange={(e) => setTagMessage(e.target.value)}
                required
                style={styles.commitInput}
              />
            </form>

            {tags.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                {tags.map((t) => (
                  <div key={t.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(229,229,229,0.03)', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ fontSize: '13px', color: 'var(--color-bone)', fontWeight: 600 }}>{t.name}</span>
                      <span style={{ fontSize: '12px', color: 'var(--color-smoke)' }}>{t.message}</span>
                    </div>
                    <button
                      onClick={() => handlePushTag(t.name)}
                      className="btn btn-secondary"
                      style={{ padding: '2px 8px', fontSize: '11px', height: '22px' }}
                      title={tr("Push tag to remote repository")}
                    >
                      {tr("Push")}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: 'var(--color-smoke)', fontSize: '13px', fontStyle: 'italic' }}>
                {tr("No version tags found.")}
              </div>
            )}
          </div>

          </div>
        </fieldset>
      </>}
      {/* Custom Resolve Conflict Modal */}
      {showCustomResolveModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <h3 style={styles.modalTitle}>{tr("Resolve Conflict:")} {customResolveFile}</h3>
            <p style={{ fontSize: '13px', color: 'var(--color-smoke)', marginBottom: '12px' }}>
              {tr("Edit the raw file content to resolve conflict markers.")}
            </p>
            {loadingCustomResolve ? (
              <div style={{ color: 'var(--color-smoke)', fontSize: '14px', padding: '20px 0' }}>{tr("Loading file content...")}</div>
            ) : (
              <form onSubmit={handleSaveCustomResolve}>
                <textarea
                  value={customResolveContent}
                  onChange={(e) => setCustomResolveContent(e.target.value)}
                  style={{
                    width: '95%',
                    height: '250px',
                    background: 'var(--color-void)',
                    border: '1px solid rgba(229,229,229,0.08)',
                    borderRadius: '8px',
                    color: 'var(--color-bone)',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    padding: '12px',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
                <div style={styles.modalActions}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowCustomResolveModal(false);
                      setCustomResolveFile('');
                      setCustomResolveContent('');
                    }}
                  >
                    {tr("Cancel")}
                  </button>
                  <button type="submit" className="btn btn-primary">
                    {tr("Mark as Resolved")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  layoutGrid: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, minmax(0, 1.2fr) minmax(0, 1fr))',
    gap: '24px',
  },
  activeBranchCard: {
    padding: '24px',
    borderRadius: 'var(--radius-cards)',
  },
  activeHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '12px',
  },
  activeHash: {
    fontFamily: 'var(--font-geist)',
    color: 'var(--color-smoke)',
    fontSize: '13px',
  },
  activeBranchName: {
    fontSize: '24px',
    fontWeight: 600,
    color: 'var(--color-paper)',
    margin: '0 0 16px 0',
  },
  commitDetails: {
    background: 'rgba(255,255,255,0.02)',
    padding: '16px',
    borderRadius: '12px',
    border: '1px solid rgba(229, 229, 229, 0.04)',
  },
  commitMsg: {
    fontSize: '14px',
    color: 'var(--color-bone)',
    fontStyle: 'italic',
    lineHeight: '1.4',
    marginBottom: '8px',
  },
  commitMeta: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
  },
  sectionHeading: {
    fontSize: '16px',
    fontWeight: 500,
    color: 'var(--color-paper)',
    marginBottom: '16px',
    marginTop: '24px',
  },
  textLinkBtn: {
    background: 'transparent',
    border: 'none',
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: '12px',
    textDecoration: 'underline',
    cursor: 'pointer',
    padding: 0,
  },
  fileDiffBtn: {
    background: 'transparent',
    border: 'none',
    color: 'var(--color-smoke)',
    fontSize: '11px',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: '2px 6px',
  },
  filesList: {
    maxHeight: '200px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: '10px',
    padding: '12px',
  },
  fileLabel: {
    display: 'flex',
    alignItems: 'center',
    cursor: 'pointer',
    padding: '4px 0',
  },
  commitInput: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: '10px',
    padding: '10px 14px',
    color: 'var(--color-bone)',
    fontSize: '14px',
    width: '95%',
    fontFamily: 'var(--font-dm-sans)',
    outline: 'none',
  },
  createBranchInput: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)',
    color: 'var(--color-bone)',
    padding: '10px 14px',
    fontSize: '14px',
    outline: 'none',
  },
  createBranchSelect: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)',
    color: 'var(--color-bone)',
    padding: '10px 14px',
    fontSize: '14px',
    outline: 'none',
    cursor: 'pointer',
  },
  branchList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  branchCard: {
    padding: '20px',
    borderRadius: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  branchHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  branchIcon: {
    color: 'var(--color-smoke)',
    fontSize: '16px',
  },
  branchName: {
    fontSize: '15px',
    fontWeight: 500,
    color: 'var(--color-paper)',
  },
  syncMetrics: {
    display: 'flex',
    gap: '10px',
    fontSize: '13px',
    fontWeight: 500,
  },
  syncMetric: {
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
  },
  branchMeta: {
    fontSize: '14px',
  },
  branchCommitMsg: {
    color: 'var(--color-bone)',
    fontStyle: 'italic',
    marginBottom: '4px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
  },
  branchAuthor: {
    color: 'var(--color-smoke)',
    fontSize: '13px',
  },
  branchActions: {
    display: 'flex',
    gap: '10px',
    marginTop: 'auto',
    paddingTop: '10px',
  },
  emptyBranches: {
    textAlign: 'center',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
    padding: '24px',
  },
  prCard: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    borderRadius: '16px',
  },
  prHeader: {
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-start',
  },
  avatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    border: '1px solid rgba(229, 229, 229, 0.1)',
  },
  prTitleBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  prLinkTitle: {
    color: 'var(--color-paper)',
    fontSize: '15px',
    fontWeight: 500,
    textDecoration: 'none',
    lineHeight: '1.3',
  },
  prSubMeta: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
  },
  prFlowBlock: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'rgba(255, 255, 255, 0.02)',
    padding: '6px 12px',
    borderRadius: '8px',
    border: '1px solid rgba(229, 229, 229, 0.04)',
    alignSelf: 'flex-start',
  },
  branchPill: {
    fontSize: '13px',
    fontFamily: 'var(--font-geist)',
    color: 'var(--color-mist)',
  },
  logTimeline: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    borderLeft: '1px solid rgba(229,229,229,0.08)',
    paddingLeft: '16px',
    marginLeft: '6px',
  },
  logItem: {
    position: 'relative',
  },
  logDot: {
    position: 'absolute',
    left: '-21px',
    top: '6px',
    width: '9px',
    height: '9px',
    borderRadius: '50%',
    background: '#818cf8',
    border: '2px solid var(--color-void)',
  },
  logContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  logHeaderRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '12px',
  },
  logHash: {
    fontFamily: 'var(--font-geist)',
    color: 'var(--color-smoke)',
  },
  logDate: {
    color: 'var(--color-smoke)',
  },
  logMessage: {
    fontSize: '13px',
    color: 'var(--color-bone)',
    fontWeight: 500,
  },
  logAuthor: {
    fontSize: '11px',
    color: 'var(--color-smoke)',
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
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '20px',
  }
};
