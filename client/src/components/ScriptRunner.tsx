import React, { useState, useEffect, useRef } from 'react';

interface Script {
  name: string;
  command: string;
  running: boolean;
  pid?: number;
}

interface ScriptRunnerProps {
  projectIndex: number;
}

export const ScriptRunner: React.FC<ScriptRunnerProps> = ({ projectIndex }) => {
  const [scripts, setScripts] = useState<Script[]>([]);
  const [activeScriptName, setActiveScriptName] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const pollTimerRef = useRef<any>(null);

  const [customCommand, setCustomCommand] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);

  useEffect(() => {
    const history = (import.meta.env.VITE_DEMO === '1' ? sessionStorage : localStorage).getItem(`history_${projectIndex}`);
    if (history) {
      setCommandHistory(JSON.parse(history));
    } else {
      setCommandHistory([]);
    }
  }, [projectIndex]);

  const handleRunCustomCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = customCommand.trim();
    if (!cmd) return;

    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd })
      });
      if (res.ok) {
        const data = await res.json();
        const newHistory = [cmd, ...commandHistory.filter(c => c !== cmd)].slice(0, 5);
        setCommandHistory(newHistory);
        (import.meta.env.VITE_DEMO === '1' ? sessionStorage : localStorage).setItem(`history_${projectIndex}`, JSON.stringify(newHistory));
        setCustomCommand('');
        
        setActiveScriptName(data.scriptName);
        await fetchScripts();
      } else {
        const data = await res.json();
        alert(`Failed to execute command: ${data.error}`);
      }
    } catch {
      alert('Network error executing command.');
    }
  };

  const fetchScripts = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts`);
      if (res.ok) {
        const data = await res.json();
        setScripts(data);
        const running = data.find((s: Script) => s.running);
        if (running && !activeScriptName) {
          setActiveScriptName(running.name);
        }
      }
    } catch (err) {
      console.error('Failed to load project scripts:', err);
    }
  };

  const fetchLogs = async (scriptName: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/${encodeURIComponent(scriptName)}/logs`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Failed to fetch script logs:', err);
    }
  };

  useEffect(() => {
    fetchScripts();
    setLogs([]);
  }, [projectIndex]);

  useEffect(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    if (activeScriptName) {
      fetchLogs(activeScriptName);
      
      // Setup polling interval to fetch logs and scripts status
      pollTimerRef.current = setInterval(() => {
        fetchLogs(activeScriptName);
        fetchScripts();
      }, 1500);
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, [activeScriptName, projectIndex]);

  // Scroll to terminal bottom when logs update
  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const handleRun = async (script: Script) => {
    setActiveScriptName(script.name);
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptName: script.name, command: script.command })
      });
      if (res.ok) {
        await fetchScripts();
      } else {
        const data = await res.json();
        alert(`Failed to start: ${data.error}`);
      }
    } catch (err) {
      alert('Error running script');
    }
  };

  const handleStop = async (scriptName: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptName })
      });
      if (res.ok) {
        await fetchScripts();
      } else {
        const data = await res.json();
        alert(`Failed to stop: ${data.error}`);
      }
    } catch (err) {
      alert('Error stopping script');
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Tasks / Command Console</h2>
          <p style={styles.subtitle}>Trigger project dev servers, build scripts, and monitor logs visually</p>
        </div>
      </div>

      <div style={styles.layout}>
        {/* Scripts Panel */}
        <div className="glass-panel" style={styles.scriptsPanel}>
          <h3 style={styles.sectionTitle}>AVAILABLE SCRIPTS</h3>
          <div style={styles.scriptsList}>
            {scripts.map(s => (
              <div 
                key={s.name}
                style={{
                  ...styles.scriptCard,
                  ...(activeScriptName === s.name ? styles.scriptCardSelected : {})
                }}
                onClick={() => setActiveScriptName(s.name)}
              >
                <div style={styles.cardHeader}>
                  <span style={styles.scriptName}>{s.name}</span>
                  <span 
                    style={{
                      ...styles.statusDot,
                      background: s.running ? '#34d399' : 'var(--color-smoke)'
                    }} 
                  />
                </div>
                <div style={styles.scriptCmd}>{s.command}</div>
                <div style={styles.cardActions} onClick={e => e.stopPropagation()}>
                  {s.running ? (
                    <button 
                      onClick={() => handleStop(s.name)} 
                      className="btn btn-secondary"
                      style={{ ...styles.cardBtn, color: '#f87171' }}
                    >
                      ⏹ Stop Process
                    </button>
                  ) : (
                    <button 
                      onClick={() => handleRun(s)} 
                      className="btn btn-primary"
                      style={styles.cardBtn}
                    >
                      ▶ Start Task
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Custom CLI form */}
          <div style={{ marginTop: '24px', borderTop: '1px solid rgba(229, 229, 229, 0.08)', paddingTop: '20px' }}>
            <h3 style={{ ...styles.sectionTitle, marginBottom: '12px' }}>ONE-OFF TASK RUNNER</h3>
            <form onSubmit={handleRunCustomCommand} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  placeholder="Enter custom command (e.g., pnpm install)..."
                  value={customCommand}
                  onChange={(e) => setCustomCommand(e.target.value)}
                  style={{
                    background: 'var(--color-void)',
                    border: '1px solid rgba(229, 229, 229, 0.08)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    color: 'var(--color-bone)',
                    fontSize: '13px',
                    fontFamily: 'var(--font-dm-sans)',
                    flexGrow: 1,
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  className="btn btn-secondary"
                  style={{ padding: '0 16px', fontSize: '13px', whiteSpace: 'nowrap' }}
                >
                  ⚡ Execute
                </button>
              </div>

              {commandHistory.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--color-smoke)', fontWeight: 600 }}>RECENT COMMANDS</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {commandHistory.map((cmd, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setCustomCommand(cmd)}
                        style={{
                          background: 'rgba(255,255,255,0.02)',
                          border: '1px solid rgba(229, 229, 229, 0.04)',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          color: 'var(--color-mist)',
                          fontSize: '11px',
                          fontFamily: 'var(--font-geist)',
                          cursor: 'pointer'
                        }}
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Console Logs Terminal */}
        <div className="glass-panel" style={styles.terminalPanel}>
          <div style={styles.terminalHeader}>
            <span style={styles.terminalTitle}>
              Console Output: {activeScriptName ? activeScriptName : 'No Active Session'}
            </span>
            {activeScriptName && (
              <button 
                onClick={() => setLogs([])}
                style={styles.clearBtn}
              >
                Clear Screen
              </button>
            )}
          </div>
          <div style={styles.terminalContent}>
            {activeScriptName ? (
              <div style={styles.terminalLines}>
                {logs.map((line, idx) => (
                  <div key={idx} style={styles.terminalLine}>{line}</div>
                ))}
                <div ref={consoleEndRef} />
              </div>
            ) : (
              <div style={styles.emptyTerminal}>
                Select an available script from the left side and trigger "Start Task" to view output logs.
              </div>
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
    gridTemplateColumns: 'var(--tool-columns, 320px minmax(0, 1fr))',
    gap: '24px',
    height: 'var(--tool-height, calc(100vh - 120px))',
  },
  scriptsPanel: {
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
  },
  scriptsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  scriptCard: {
    background: 'rgba(255,255,255,0.02)',
    border: '1px solid rgba(229, 229, 229, 0.04)',
    borderRadius: '16px',
    padding: '16px',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  scriptCardSelected: {
    background: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(229, 229, 229, 0.08)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
  },
  scriptName: {
    color: 'var(--color-paper)',
    fontWeight: 500,
    fontSize: '14px',
  },
  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
  },
  scriptCmd: {
    fontSize: '12px',
    color: 'var(--color-smoke)',
    fontFamily: 'var(--font-geist)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    marginBottom: '12px',
  },
  cardActions: {
    display: 'flex',
    justifyContent: 'flex-end',
  },
  cardBtn: {
    height: '28px',
    padding: '0 12px',
    fontSize: '12px',
    borderRadius: 'var(--radius-pill)',
  },
  terminalPanel: {
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--color-void)',
    border: '1px solid rgba(229,229,229,0.08)',
    borderRadius: 'var(--radius-cards)',
    overflow: 'hidden',
  },
  terminalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 20px',
    background: 'rgba(29, 29, 29, 0.9)',
    borderBottom: '1px solid rgba(229, 229, 229, 0.06)',
  },
  terminalTitle: {
    color: 'var(--color-mist)',
    fontSize: '13px',
    fontFamily: 'var(--font-geist)',
  },
  clearBtn: {
    background: 'transparent',
    border: 'none',
    color: 'var(--color-smoke)',
    fontSize: '12px',
    cursor: 'pointer',
    textDecoration: 'underline',
  },
  terminalContent: {
    flexGrow: 1,
    padding: '20px',
    overflowY: 'auto',
    fontFamily: 'var(--font-geist)',
    fontSize: '13px',
    lineHeight: '1.5',
    color: '#34d399', // retro terminal green
  },
  terminalLines: {
    display: 'flex',
    flexDirection: 'column',
  },
  terminalLine: {
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
  },
  emptyTerminal: {
    display: 'flex',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--color-smoke)',
    textAlign: 'center',
    padding: '40px',
  },
};
