import { useCallback, useEffect, useState } from 'react';
import { Clock3, Cpu, Database, Globe, MemoryStick, RefreshCw, Square, Terminal, ArrowUpRight } from 'lucide-react';

interface ProcessInfo {
  key: string;
  scriptName: string;
  pid?: number;
  projectIndex: number;
}
interface Diagnostics {
  cpuCount: number;
  cpuLoad: number | null;
  memoryUsage: number;
  usedMemoryGB: number;
  totalMemoryGB: number;
  systemUptime: number;
  activeProcesses: ProcessInfo[];
}
interface Health {
  db: { connected: boolean; latencyMs: number; error?: string };
  api: { status: string; latencyMs: number };
}
interface DashboardProps {
  project: {projectName: string; environments: Record<string, {db: { type: string }; apiUrl?: string}>};
  projectIndex: number;
  healthData: Record<string, Health> | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
}

function uptime(seconds: number) {
  return [Math.floor(seconds / 86400) + 'd', Math.floor(seconds / 3600) % 24 + 'h',
    Math.floor(seconds / 60) % 60 + 'm'].slice(seconds < 86400 ? 1 : 0).join(' ');
}

export function Dashboard({ project, projectIndex, healthData, loading, onRefresh, onNavigate }: DashboardProps) {
  const [stats, setStats] = useState<Diagnostics | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [stopping, setStopping] = useState<string | null>(null);
  const [error, setError] = useState('');
  const refreshStats = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('http://localhost:5000/api/system/diagnostics', { signal });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data?.activeProcesses) || !Number.isFinite(data.systemUptime)
        || !Number.isFinite(data.memoryUsage)) throw new Error('Incomplete diagnostics');
      if (!signal?.aborted) {
        setStats(data);
        setUnavailable(false);
      }
    } catch {
      if (!signal?.aborted) setUnavailable(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      if (!document.hidden) await refreshStats(controller.signal);
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 3000);
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [refreshStats]);

  async function stop(process: ProcessInfo) {
    if (!window.confirm('Stop ' + process.scriptName + ' in ' + project.projectName + '?')) return;
    setStopping(process.key);
    setError('');
    try {
      const response = await fetch('http://localhost:5000/api/projects/' + projectIndex + '/scripts/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptName: process.scriptName }),
      });
      if (!response.ok) throw new Error();
      await refreshStats();
    } catch {
      setError('Could not stop ' + process.scriptName + '. Check your server connection.');
    } finally {
      setStopping(null);
    }
  }

  if (!project) return null;
  const processes = stats?.activeProcesses.filter(proc => proc.projectIndex === projectIndex) ?? [];
  const endpoints = Object.entries(project.environments);
  const demo = import.meta.env.VITE_DEMO === '1';
  return (
    <div className="overview">
      <header className="overview-title">
        <div>
          <div className="project-line">{project.projectName} {demo && <span>Demo</span>}</div>
          <h1>Environments</h1>
        </div>
        <button className="btn btn-secondary" disabled={loading} onClick={() => { onRefresh(); refreshStats(); }}>
          <RefreshCw size={15} /> {loading ? 'Checking…' : 'Refresh'}
        </button>
      </header>

      <section className="telemetry" aria-label="Host diagnostics">
        <div>
          <h3><Cpu /> CPU usage</h3>
          <strong>{stats?.cpuLoad == null ? '—' : stats.cpuLoad + '%'}</strong>
          <small>{stats ? stats.cpuCount + ' cores' : 'Awaiting data'}</small>
          <meter aria-label="CPU usage" max={100} value={stats?.cpuLoad ?? 0} />
        </div>
        <div>
          <h3><MemoryStick /> Memory</h3>
          <strong>{stats ? stats.memoryUsage + '%' : '—'}</strong>
          <small>{stats && stats.usedMemoryGB + ' / ' + stats.totalMemoryGB + ' GB'}</small>
          <meter aria-label="Memory usage" max={100} value={stats?.memoryUsage ?? 0} />
        </div>
        <div>
          <h3><Clock3 /> Host uptime</h3>
          <strong>{stats ? uptime(stats.systemUptime) : '—'}</strong>
          <small className="poll-state">{unavailable ? 'Disconnected' : stats ? (demo ? 'Simulated activity' : 'Updates every 3s') : 'Connecting…'}</small>
        </div>
      </section>
      {unavailable && <p role="alert">Host metrics unavailable. Check the MCONTROL server.</p>}

      <section className="service-section">
        <h2>Service health</h2>
        <div className="service-grid">
          {endpoints.map(([name, config]) => {
            const status = healthData?.[name];
            const online = status?.db.connected && (!config.apiUrl || status.api.status === 'healthy');
            return <article key={name}>
              <header><h3>{name}</h3>
                <span className={'health ' + (!status ? 'unknown' : online ? 'online' : 'offline')}>
                  {!status ? (loading ? 'Checking' : 'Unavailable') : online ? 'Operational' : 'Degraded'}
                </span>
              </header>
              <div className="service">
                <Database /><div><strong>{config.db.type}</strong><small>{status ? status.db.connected ? 'Connected' : 'Disconnected' : 'Database'}</small></div>
                <span>{status?.db.connected ? status.db.latencyMs + ' ms' : '—'}</span>
              </div>
              {status?.db.error && <p role="alert">{status.db.error}</p>}
              <div className="service">
                <Globe /><div><strong>API</strong><small title={config.apiUrl}>{config.apiUrl || 'Unconfigured'}</small></div>
                <span>{!config.apiUrl || !status ? '—' : status.api.status === 'healthy' ? status.api.latencyMs + ' ms' : 'Offline'}</span>
              </div>
            </article>;
          })}
        </div>
        {!endpoints.length && <button className="btn" onClick={() => onNavigate('settings')}>Configure environments</button>}
      </section>

      <section className="process-section">
        <header>
          <h2>Running tasks {stats && <small>{processes.length}</small>}</h2>
          <button onClick={() => onNavigate('unifiedlogs')}>View logs <ArrowUpRight size={15} /></button>
        </header>
        <div className="process-list">
          {processes.map(proc => <div key={proc.key}>
            <Terminal size={16} /><strong>{proc.scriptName}</strong>
            <small>PID {proc.pid ?? '—'}</small>
            <button disabled={!!stopping || unavailable} onClick={() => stop(proc)} aria-label={'Stop ' + proc.scriptName}>
              <Square size={12} />{stopping === proc.key ? 'Stopping…' : 'Stop'}
            </button>
          </div>)}
          {!processes.length && <div>{stats ? 'No tasks running' : 'Waiting for task data'}
            <button onClick={() => onNavigate('tasks')}>Tasks Console <ArrowUpRight size={15} /></button>
          </div>}
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
