import { tr } from '../language';
import { useEffect, useState } from 'react';
import { Pause, Play, Search } from 'lucide-react';

interface LogLine {
  scriptName: string;
  text: string;
}

export function UnifiedLogsStreamer({ projectIndex }: { projectIndex: number }) {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [paused, setPaused] = useState(false);
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const response = await fetch(`http://localhost:5000/api/projects/${projectIndex}/scripts/all/logs`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setLogs(data.logs ?? []);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
      if (!controller.signal.aborted) timer = window.setTimeout(load, 1500);
    }
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [projectIndex, paused]);

  const sources = [...new Set(logs.map(line => line.scriptName))];
  const term = query.trim().toLowerCase();
  const visible = logs.filter(line => !hidden.includes(line.scriptName) &&
    (line.scriptName + ' ' + line.text).toLowerCase().includes(term));

  return <div className="overview">
    <header className="overview-title">
      <h1>{tr("Unified Logs")}</h1>
      <button className="btn btn-secondary" onClick={() => setPaused(!paused)}>
        {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? tr('Resume') : tr('Pause')}
      </button>
    </header>
    <label className="log-search">
      <Search size={16} />
      <input type="search" aria-label={tr("Filter logs")} placeholder={tr("Search messages or sources")}
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <div className="log-filters">
      {sources.map(source => <label key={source}>
        <input type="checkbox" checked={!hidden.includes(source)} onChange={() =>
          setHidden(prev => prev.includes(source) ? prev.filter(name => name !== source) : [...prev, source])} />
        {source}
      </label>)}
      <small>{visible.length} / {logs.length} {tr("lines")}</small>
    </div>
    {failed && <p role="alert">{tr("Connection lost. Retrying…")}</p>}
    <div className="log-feed">
      {visible.map((line, index) => <div key={index}><span>{line.scriptName}</span>{line.text}</div>)}
      {!visible.length && <p>{logs.length ? tr('No lines match your filters.') : tr('No log output yet.')}</p>}
    </div>
  </div>;
}
