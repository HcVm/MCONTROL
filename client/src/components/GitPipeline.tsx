import React, { useState } from 'react';

interface BranchInfo {
  name: string;
  isCurrent: boolean;
  ahead: number;
  behind: number;
  lastCommitHash: string;
  lastCommitMessage: string;
  lastCommitAuthor: string;
  lastCommitDate: string;
}

interface GitPipelineProps {
  project: any;
  branches: BranchInfo[];
  loading: boolean;
  gitStatus: any;
  onRefresh: () => void;
  onCheckout: (branchName: string) => Promise<void>;
  onViewDiff: (from: string, to: string) => void;
}

export const GitPipeline: React.FC<GitPipelineProps> = ({
  branches,
  loading,
  gitStatus,
  onRefresh,
  onCheckout,
  onViewDiff,
}) => {
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);

  const handleCheckout = async (name: string) => {
    setCheckoutLoading(name);
    try {
      await onCheckout(name);
    } finally {
      setCheckoutLoading(null);
    }
  };

  const activeBranch = branches.find((b) => b.isCurrent);
  const otherBranches = branches.filter((b) => !b.isCurrent);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Git Workspace Pipeline</h2>
          <p style={styles.subtitle}>Branch synchronization status against production target</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button onClick={onRefresh} className="btn btn-secondary" disabled={loading}>
            {loading ? 'Polling Git...' : '🔄 Pull Git Details'}
          </button>
        </div>
      </div>

      {gitStatus && (
        <div className="glass-panel" style={styles.statusBanner}>
          <div style={styles.statusRow}>
            <span>Working Tree:</span>
            <span className={gitStatus.isClean ? 'badge badge-success' : 'badge badge-warning'}>
              <span className="badge-dot" /> {gitStatus.isClean ? 'CLEAN' : 'MODIFIED'}
            </span>
          </div>
          {!gitStatus.isClean && (
            <div style={styles.statusDetails}>
              {gitStatus.modifiedFiles.length > 0 && (
                <div>📝 Modified: {gitStatus.modifiedFiles.length} files</div>
              )}
              {gitStatus.createdFiles.length > 0 && (
                <div>🆕 Untracked: {gitStatus.createdFiles.length} files</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Checkout Branch Panel */}
      {activeBranch && (
        <div className="glass-panel neon-border" style={styles.activeBranchCard}>
          <div style={styles.activeHeader}>
            <span className="badge badge-info">
              <span className="badge-dot" /> ACTIVE CHECKOUT
            </span>
            <span style={styles.activeHash}>{activeBranch.lastCommitHash.substring(0, 7)}</span>
          </div>
          <h3 style={styles.activeBranchName}> {activeBranch.name}</h3>
          
          <div style={styles.commitDetails}>
            <div style={styles.commitMsg}>"{activeBranch.lastCommitMessage}"</div>
            <div style={styles.commitMeta}>
              By <strong>{activeBranch.lastCommitAuthor}</strong> on {new Date(activeBranch.lastCommitDate).toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* Other Branches list & ahead/behind metrics */}
      <h3 style={styles.sectionHeading}>Other Project Branches</h3>
      <div style={styles.branchList}>
        {otherBranches.length > 0 ? (
          otherBranches.map((branch) => {
            const isAhead = branch.ahead > 0;
            const isBehind = branch.behind > 0;

            return (
              <div key={branch.name} className="glass-panel" style={styles.branchCard}>
                <div style={styles.branchHeader}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={styles.branchIcon}></span>
                    <span style={styles.branchName}>{branch.name}</span>
                  </div>
                  <div style={styles.syncMetrics}>
                    <span
                      style={{
                        ...styles.syncMetric,
                        color: isAhead ? 'var(--accent-success)' : 'var(--text-muted)',
                      }}
                      title="Commits ahead of main"
                    >
                      ▲ {branch.ahead}
                    </span>
                    <span
                      style={{
                        ...styles.syncMetric,
                        color: isBehind ? 'var(--accent-error)' : 'var(--text-muted)',
                      }}
                      title="Commits behind main"
                    >
                      ▼ {branch.behind}
                    </span>
                  </div>
                </div>

                <div style={styles.branchMeta}>
                  <div style={styles.branchCommitMsg}>"{branch.lastCommitMessage}"</div>
                  <div style={styles.branchAuthor}>
                    Last commit by {branch.lastCommitAuthor} • {branch.lastCommitHash.substring(0, 7)}
                  </div>
                </div>

                <div style={styles.branchActions}>
                  <button
                    onClick={() => handleCheckout(branch.name)}
                    className="btn btn-secondary"
                    disabled={checkoutLoading !== null}
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  >
                    {checkoutLoading === branch.name ? 'Checking out...' : 'Checkout'}
                  </button>
                  <button
                    onClick={() => onViewDiff(branch.name, 'main')}
                    className="btn"
                    style={{ padding: '6px 12px', fontSize: '0.8rem', opacity: 0.8 }}
                  >
                    View Diff
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div style={styles.emptyBranches}>No other local branches detected</div>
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
  statusBanner: {
    padding: '16px 24px',
    marginBottom: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  statusRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '0.95rem',
  },
  statusDetails: {
    fontSize: '0.85rem',
    color: 'var(--text-muted)',
    display: 'flex',
    gap: '16px',
  },
  activeBranchCard: {
    padding: '24px',
    background: 'rgba(99, 102, 241, 0.08)',
    marginBottom: '36px',
  },
  activeHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '12px',
  },
  activeHash: {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.8rem',
    color: 'var(--text-muted)',
  },
  activeBranchName: {
    fontSize: '1.5rem',
    fontWeight: 700,
    marginBottom: '16px',
    color: '#ffffff',
  },
  commitDetails: {
    borderLeft: '2px solid var(--primary)',
    paddingLeft: '16px',
  },
  commitMsg: {
    fontSize: '0.95rem',
    fontWeight: 500,
    fontStyle: 'italic',
    marginBottom: '6px',
  },
  commitMeta: {
    fontSize: '0.8rem',
    color: 'var(--text-muted)',
  },
  sectionHeading: {
    fontSize: '1.1rem',
    fontWeight: 600,
    color: 'var(--text-muted)',
    marginBottom: '16px',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  branchList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: '20px',
  },
  branchCard: {
    padding: '20px',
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
    fontSize: '1.2rem',
    color: 'var(--secondary)',
  },
  branchName: {
    fontSize: '1rem',
    fontWeight: 600,
    wordBreak: 'break-all',
  },
  syncMetrics: {
    display: 'flex',
    gap: '10px',
    fontSize: '0.8rem',
    fontWeight: 'bold',
  },
  syncMetric: {
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
  },
  branchMeta: {
    fontSize: '0.85rem',
  },
  branchCommitMsg: {
    color: 'var(--text-main)',
    fontStyle: 'italic',
    marginBottom: '4px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
  },
  branchAuthor: {
    color: 'var(--text-muted)',
    fontSize: '0.75rem',
  },
  branchActions: {
    display: 'flex',
    gap: '10px',
    marginTop: 'auto',
    paddingTop: '10px',
  },
  emptyBranches: {
    gridColumn: '1 / -1',
    textAlign: 'center',
    color: 'var(--text-muted)',
    fontStyle: 'italic',
    padding: '24px',
  },
};
