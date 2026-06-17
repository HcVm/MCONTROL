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
          <span style={styles.logoText}>MISSION CONTROL</span>
        </div>
        <div style={styles.badge}>v1.0.0</div>
      </div>

      <div style={styles.section}>
        <h3 style={styles.sectionTitle}>ACTIVE PROJECT</h3>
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
          <div style={styles.noProjects}>No projects configured</div>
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
          <span style={styles.navIcon}>⚡</span> Environments & Health
        </button>
        
        <button
          onClick={() => setActiveTab('git')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'git' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}></span> Git Pipeline & Branches
        </button>

        <button
          onClick={() => setActiveTab('migrations')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'migrations' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}></span> Database Migrations
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          style={{
            ...styles.navItem,
            ...(activeTab === 'settings' ? styles.navItemActive : {}),
          }}
        >
          <span style={styles.navIcon}>⚙</span> Settings & Config
        </button>
      </nav>

      <div style={styles.footer}>
        <button onClick={onAddProjectClick} className="btn btn-secondary" style={{ width: '100%' }}>
          + Add New Project
        </button>
      </div>
    </aside>
  );
};

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    background: 'rgba(15, 19, 26, 0.95)',
    borderRight: '1px solid var(--border-color)',
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    padding: '24px',
    position: 'sticky',
    top: 0,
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
    borderRadius: '4px',
    background: 'linear-gradient(135deg, var(--primary), var(--secondary))',
    boxShadow: '0 0 8px var(--primary-glow)',
  },
  logoText: {
    fontWeight: 800,
    fontSize: '1.1rem',
    letterSpacing: '1px',
    background: 'linear-gradient(90deg, #ffffff, var(--text-muted))',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
  badge: {
    fontSize: '0.65rem',
    background: 'rgba(255,255,255,0.06)',
    padding: '3px 8px',
    borderRadius: '4px',
    border: '1px solid var(--border-color)',
    color: 'var(--text-muted)',
    fontWeight: 'bold',
  },
  section: {
    marginBottom: '28px',
  },
  sectionTitle: {
    fontSize: '0.75rem',
    color: 'var(--text-muted)',
    fontWeight: 700,
    letterSpacing: '1px',
    marginBottom: '8px',
  },
  select: {
    width: '100%',
    background: 'var(--bg-darker)',
    border: '1px solid var(--border-color)',
    borderRadius: '8px',
    color: 'var(--text-main)',
    padding: '10px 12px',
    fontSize: '0.9rem',
    outline: 'none',
    cursor: 'pointer',
  },
  noProjects: {
    fontSize: '0.85rem',
    color: 'var(--accent-error)',
  },
  nav: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    flexGrow: 1,
  },
  navItem: {
    background: 'transparent',
    border: 'none',
    color: 'var(--text-muted)',
    padding: '12px 16px',
    borderRadius: '8px',
    textAlign: 'left',
    fontSize: '0.9rem',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'var(--transition-smooth)',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  navItemActive: {
    background: 'rgba(99, 102, 241, 0.1)',
    color: '#ffffff',
    border: '1px solid rgba(99, 102, 241, 0.2)',
  },
  navIcon: {
    fontSize: '1.1rem',
  },
  footer: {
    marginTop: 'auto',
  },
};
