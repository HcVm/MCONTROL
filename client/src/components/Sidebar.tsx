import React from 'react';

interface SidebarProps {
  projects: any[];
  activeProjectIndex: number;
  setActiveProjectIndex: (index: number) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onAddProjectClick: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  projects,
  activeProjectIndex,
  setActiveProjectIndex,
  activeTab,
  setActiveTab,
  onAddProjectClick,
}) => {
  return (
    <aside style={styles.sidebar}>
      <div style={styles.header}>
        <div style={styles.logoContainer}>
          <div style={styles.logoIcon} />
          <span style={styles.logoText}>Dimension</span>
        </div>
        <div style={{ ...styles.badge, cursor: 'pointer' }} onClick={() => setActiveTab('blueprint')} title="Specs Manual">MControl</div>
      </div>

      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>ACTIVE TARGET</h3>
        {projects.length > 0 ? (
          <select
            value={activeProjectIndex}
            onChange={(e) => setActiveProjectIndex(Number(e.target.value))}
            style={styles.select}
          >
            {projects.map((p, index) => (
              <option key={index} value={index}>
                {p.projectName}
              </option>
            ))}
          </select>
        ) : (
          <div style={styles.noProjects}>No targets configured</div>
        )}
      </div>

      <nav style={styles.nav}>
        <button
          onClick={() => setActiveTab('environments')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'environments' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>⚡</span> Environments
        </button>
        
        <button
          onClick={() => setActiveTab('git')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'git' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}></span> Git Pipeline
        </button>

        <button
          onClick={() => setActiveTab('migrations')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'migrations' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}></span> Migrations
        </button>

        <button
          onClick={() => setActiveTab('dbexplorer')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'dbexplorer' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>📊</span> DB Explorer
        </button>

        <button
          onClick={() => setActiveTab('env')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'env' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>📝</span> Env Editor
        </button>

        <button
          onClick={() => setActiveTab('tasks')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'tasks' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>💻</span> Tasks Console
        </button>

        <button
          onClick={() => setActiveTab('packages')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'packages' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>📦</span> Packages
        </button>

        <button
          onClick={() => setActiveTab('docker')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'docker' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>🐳</span> Docker
        </button>

        <button
          onClick={() => setActiveTab('webhooks')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'webhooks' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>🔗</span> Webhooks
        </button>

        <button
          onClick={() => setActiveTab('unifiedlogs')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'unifiedlogs' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>📋</span> Unified Logs
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'settings' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>⚙</span> Settings
        </button>

        <button
          onClick={() => setActiveTab('initializr')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'initializr' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>🚀</span> Initializr
        </button>
      </nav>

      <div style={styles.footer}>
        <button onClick={onAddProjectClick} className="btn btn-secondary" style={{ width: '100%' }}>
          + Add New Target
        </button>
      </div>
    </aside>
  );
};

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    background: 'rgba(29, 29, 29, 0.75)',
    borderRight: '1px solid rgba(229, 229, 229, 0.08)',
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    padding: '24px',
    position: 'sticky',
    top: 0,
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '32px',
  },
  logoContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  logoIcon: {
    width: '16px',
    height: '16px',
    borderRadius: '50%',
    background: 'var(--color-paper)',
  },
  logoText: {
    fontWeight: 500,
    fontSize: '1.2rem',
    color: 'var(--color-paper)',
  },
  badge: {
    fontSize: '0.65rem',
    background: 'rgba(255,255,255,0.06)',
    padding: '4px 10px',
    borderRadius: '9999px', // pill shaped badge
    border: '1px solid rgba(229, 229, 229, 0.1)',
    color: 'var(--color-mist)',
    fontWeight: 500,
    textTransform: 'uppercase',
  },
  section: {
    marginBottom: '28px',
  },
  sectionTitle: {
    fontSize: '14px',
    color: 'var(--color-smoke)',
    fontWeight: 500,
    letterSpacing: '0.35px',
    marginBottom: '8px',
  },
  select: {
    width: '100%',
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)', // 10px inputs radius
    color: 'var(--color-bone)',
    padding: '10px 12px',
    fontSize: '15px',
    outline: 'none',
    cursor: 'pointer',
    fontFamily: 'var(--font-dm-sans)',
  },
  noProjects: {
    fontSize: '14px',
    color: '#f87171',
  },
  nav: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    flexGrow: 1,
  },
  navItem: {
    background: 'transparent',
    border: '1px solid transparent',
    color: 'var(--color-mist)',
    padding: '10px 20px',
    borderRadius: 'var(--radius-pill)', // pill shape default for interactive
    textAlign: 'left',
    fontSize: '15px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'var(--transition-smooth)',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    fontFamily: 'var(--font-dm-sans)',
  },
  navItemActive: {
    background: 'rgba(255, 255, 255, 0.05)',
    color: 'var(--color-paper)',
    border: '1px solid rgba(229, 229, 229, 0.1)',
  },
  navIcon: {
    fontSize: '1.1rem',
  },
  footer: {
    marginTop: 'auto',
  },
};
