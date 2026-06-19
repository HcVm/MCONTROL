import React, { useState, useEffect } from 'react';

interface UnifiedLogsStreamerProps {
  projectIndex: number;
}

export const UnifiedLogsStreamer: React.FC<UnifiedLogsStreamerProps> = ({ projectIndex }) => {
  const [logs, setLogs] = useState<Array<{ scriptName: string; text: string }>>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [activeSources, setActiveSources] = useState<Record<string, boolean>>({});


  const fetchLogs = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/all/logs`);
      if (res.ok) {
        const data = await res.json();
        const logsList: Array<{ scriptName: string; text: string }> = data.logs || [];
        setLogs(logsList);
        
        // Extract unique sources
        const uniqueSources = Array.from(new Set(logsList.map(l => l.scriptName)));
        setSources(uniqueSources);
        
        // Initialize source filters if not set
        setActiveSources(prev => {
          const next = { ...prev };
          uniqueSources.forEach(src => {
            if (next[src] === undefined) {
              next[src] = true;
            }
          });
          return next;
        });
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 1500);
    return () => clearInterval(interval);
  }, [projectIndex]);

  const toggleSource = (src: string) => {
    setActiveSources(prev => ({
      ...prev,
      [src]: !prev[src]
    }));
  };

  const filteredLogs = logs.filter(l => activeSources[l.scriptName]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Unified Debugger Logs</h2>
          <p style={styles.subtitle}>Consolidate outputs from all background scripts in a single real-time stream</p>
        </div>
      </div>

      <div style={styles.layout}>
        {/* Left column: Filters */}
        <div className="glass-panel" style={styles.filtersPanel}>
          <h3 style={styles.sectionTitle}>Log Sources</h3>
          {sources.length > 0 ? (
            <div style={styles.sourcesList}>
              {sources.map(src => (
                <label key={src} style={styles.sourceLabel}>
                  <input
                    type="checkbox"
                    checked={activeSources[src] !== false}
                    onChange={() => toggleSource(src)}
                    style={{ marginRight: '10px' }}
                  />
                  <span>💻 {src}</span>
                </label>
              ))}
            </div>
          ) : (
            <div style={styles.empty}>No active background tasks emitting logs.</div>
          )}
        </div>

        {/* Right column: Combined terminal feed */}
        <div className="glass-panel" style={styles.terminalPanel}>
          <h3 style={styles.sectionTitle}>Unified Output Feed</h3>
          <div style={styles.terminalContainer}>
            {filteredLogs.length > 0 ? (
              <pre style={styles.terminalPre}>
                {filteredLogs.map((l, idx) => (
                  <div key={idx} style={styles.logLine}>
                    <span style={styles.sourceTag}>[{l.scriptName}]</span>
                    <span style={styles.logText}> {l.text}</span>
                  </div>
                ))}
              </pre>
            ) : (
              <div style={styles.empty}>Empty log feed. Select sources to review output logs.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '24px',
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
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
  layout: {
    display: 'grid',
    gridTemplateColumns: '240px 1fr',
    gap: '24px',
    height: 'calc(100vh - 120px)',
  },
  filtersPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
  },
  terminalPanel: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  sectionTitle: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    fontWeight: 700,
    letterSpacing: '0.5px',
    margin: '0 0 16px 0',
    textTransform: 'uppercase',
  },
  sourcesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  sourceLabel: {
    display: 'flex',
    alignItems: 'center',
    fontSize: '14px',
    color: 'var(--color-bone)',
    cursor: 'pointer',
  },
  terminalContainer: {
    flexGrow: 1,
    overflow: 'auto',
    background: 'rgba(10, 10, 10, 0.95)',
    borderRadius: '10px',
    padding: '16px',
    border: '1px solid rgba(229,229,229,0.06)',
  },
  terminalPre: {
    background: 'transparent',
    margin: 0,
    whiteSpace: 'pre-wrap',
    lineHeight: '1.5',
    fontFamily: 'var(--font-geist)',
    fontSize: '12px',
  },
  logLine: {
    marginBottom: '4px',
  },
  sourceTag: {
    color: '#818cf8',
    fontWeight: 600,
  },
  logText: {
    color: '#e2e8f0',
  },
  empty: {
    fontSize: '13px',
    color: 'var(--color-smoke)',
    fontStyle: 'italic',
  },
};
