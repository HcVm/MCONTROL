import { tr } from '../language';
import { useEffect, useRef, useState } from 'react';
import { Box, Terminal, Pause, Play, RefreshCw, Square, RotateCw, Search } from 'lucide-react';
import './tools.css';

interface Container {
  id: string;
  name: string;
  image: string;
  ports: string;
  status: string;
}
interface Script {
  name: string;
  command: string;
  running: boolean;
  pid?: number;
}
interface Item {
  id: string;
  name: string;
  detail: string;
  status: string;
  running: boolean;
  extra: string;
}

async function request(path: string, signal?: AbortSignal, body?: object) {
  const response = await fetch(
    'http://localhost:5000/api/' + path,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { signal },
  );
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(data.error || response.statusText);
  return data;
}

function Output({ path, name }: { path: string; name: string }) {
  const [lines, setLines] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [follow, setFollow] = useState(true);
  const [hidden, setHidden] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    async function read() {
      try {
        if (!document.hidden) {
          const data = await request(path, signal);
          if (!signal.aborted) {
            setLines(data.logs ?? []);
            setError('');
          }
        }
      } catch {
        if (!signal.aborted) setError(tr('Could not read output. Retrying…'));
      } finally {
        if (!signal.aborted) timer = window.setTimeout(read, path.startsWith('docker') ? 5000 : 1800);
      }
    }
    read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, paused]);
  const start = hidden.every((line, i) => line === lines[i]) ? hidden.length : 0;
  const visible = lines.slice(start).filter((line) => line.toLowerCase().includes(filter.toLowerCase()));
  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [follow, lines, filter]);
  return (
    <section className="tool-panel output">
      <div className="tool-row">
        <strong>
          <Terminal size={16} /> {name}
        </strong>
        <button onClick={() => setPaused(!paused)}>
          {paused ? <Play /> : <Pause />}
          {paused ? tr('Resume') : tr('Pause')}
        </button>
      </div>
      <div className="tool-row">
        <input
          type="search"
          placeholder={tr("Filter output")}
          aria-label={tr("Filter output")}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span>{visible.length} {tr("lines")}</span>
      </div>
      {error && <p role="alert">{tr(error)}</p>}
      <div className="tool-screen" ref={box} tabIndex={0} aria-label={tr("Output")}>
        {visible.map((line, i) => (
          <div key={i}>
            <span>{i + 1}</span>
            <code>{line}</code>
          </div>
        ))}
        {!visible.length && <p>{filter ? tr('No matching lines.') : tr('No output yet.')}</p>}
      </div>
      <div className="tool-row">
        <label>
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> {tr("Follow output")}
        </label>
        <button onClick={() => setHidden(hidden.length ? [] : lines)}>
          {hidden.length ? tr('Restore') : tr('Clear view')}
        </button>
      </div>
    </section>
  );
}

export function RuntimePanel({ projectIndex }: { projectIndex?: number }) {
  const docker = projectIndex === undefined;
  const base = docker ? 'docker/containers' : 'projects/' + projectIndex + '/scripts';
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState('');
  const [filter, setFilter] = useState('');
  const [state, setState] = useState('All');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [command, setCommand] = useState('');
  const [custom, setCustom] = useState('');
  const key = 'history_' + projectIndex;
  const demo = import.meta.env.VITE_DEMO === '1';
  const [history, setHistory] = useState<string[]>(() => {
    if (docker || demo) return [];
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(stored) ? stored.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    async function load() {
      try {
        if (!document.hidden) {
          const data = await request(base, signal);
          if (signal.aborted) return;
          const list: Item[] = docker
            ? data.containers.map((c: Container) => ({
                id: c.id,
                name: c.name,
                detail: c.image,
                status: c.status,
                running: /^(up|running)\b/i.test(c.status),
                extra: c.ports || '',
              }))
            : data.map((s: Script) => ({
                id: s.name,
                name: s.name,
                detail: s.command,
                running: s.running,
                status: s.running ? 'Running' : 'Idle',
                extra: s.running && s.pid ? 'PID ' + s.pid : '',
              }));
          setItems(list);
          setError('');
        }
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : tr('Service unreachable'));
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          timer = window.setTimeout(load, docker ? 10000 : 3500);
        }
      }
    }
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [base, docker, version]);

  async function act(action: string, item?: Item) {
    if (busy || (item && action !== 'start' && !confirm(tr(action==='restart'?'Restart':'Stop') + ' ' + item.name + '?'))) return;
    setBusy(true);
    setActionError('');
    try {
      if (item) {
        if (docker)
          await request(base + '/' + encodeURIComponent(item.id) + '/action', undefined, { action });
        else
          await request(base + (action === 'start' ? '/run' : '/stop'), undefined, {
            scriptName: item.name,
            command: item.detail,
          });
        setSelected(item.id);
      } else {
        const cmd = command.trim();
        const data = await request(base + '/custom', undefined, { command: cmd });
        setCustom(data.scriptName);
        setSelected(data.scriptName);
        const recent = [cmd, ...history.filter((h) => h !== cmd)].slice(0, 5);
        setHistory(recent);
        try {
          localStorage.setItem(key, JSON.stringify(recent));
        } catch {
          /* storage optional */
        }
        setCommand('');
      }
      refresh((v) => v + 1);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : tr('Action failed'));
    } finally {
      setBusy(false);
    }
  }
  const running = items.filter((x) => x.running).length;
  const list = items.filter(
    (x) =>
      (state === 'All' || x.running === (state === 'Running')) &&
      [x.name, x.detail, x.id, x.extra].join(' ').toLowerCase().includes(filter.toLowerCase()),
  );
  const active =
    selected && selected === custom
      ? custom
      : (items.find((x) => x.id === selected) ?? items.find((x) => x.running) ?? items[0])?.id;
  const name = items.find((x) => x.id === active)?.name ?? active;
  const Icon = docker ? Box : Terminal;
  return (
    <div className="overview tools">
      <header className="overview-title">
        <div>
          <div className="project-line">
            {running} {tr("running ·")} {items.length} {docker ? tr('containers') : tr('scripts')}
          </div>
          <h1>{docker ? 'Docker' : tr('Tasks Console')}</h1>
        </div>
        <button
          className="btn btn-secondary"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            refresh((v) => v + 1);
          }}
        >
          <RefreshCw size={15} /> {tr("Refresh")}
        </button>
      </header>
      {(error || actionError) && <p role="alert">{tr(error || actionError)}</p>}
      <div className="runtime-grid">
        <div>
          <div className="tool-row">
            <Search size={16} />
            <input
              type="search"
              aria-label={tr("Search resources")}
              placeholder={docker ? tr('Name, image or port') : tr('Script or command')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <select aria-label={tr("Status")} value={state} onChange={(e) => setState(e.target.value)}>
              {['All', 'Running', docker ? 'Stopped' : 'Idle'].map((s) => (
                <option key={s} value={s}>{tr(s)}</option>
              ))}
            </select>
          </div>
          <div className="tool-panel resource-list">
            {list.map((x) => (
              <div key={x.id} className={active === x.id ? 'chosen' : ''}>
                <button className="resource" aria-pressed={active === x.id} onClick={() => setSelected(x.id)}>
                  <strong>
                    <Icon /> {x.name}
                  </strong>
                  <code>{x.detail}</code>
                  <small>
                    <span className={x.running ? 'live' : ''}>{tr(x.status)}</span> {docker && x.id.slice(0, 12)}{' '}
                    {docker && !x.extra ? tr('No published ports') : x.extra}
                  </small>
                </button>
                <div>
                  <button
                    disabled={busy || !!error}
                    aria-label={(x.running ? tr('Stop ') : tr('Start ')) + x.name}
                    onClick={() => act(x.running ? 'stop' : 'start', x)}
                  >
                    {x.running ? <Square /> : <Play />}
                    {x.running ? tr('Stop') : tr('Start')}
                  </button>
                  {docker && (
                    <button
                      disabled={busy || !!error}
                      title={tr("Restart")}
                      aria-label={tr('Restart ') + x.name}
                      onClick={() => act('restart', x)}
                    >
                      <RotateCw />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {!list.length && (
              <p>
                {loading
                  ? tr('Loading…')
                  : items.length
                    ? tr('No matching results.')
                    : docker
                      ? tr('No containers found.')
                      : tr('No scripts found.')}
              </p>
            )}
          </div>
          {!docker &&
            (demo ? (
              <p>{tr("Demo · Use the listed scripts. Custom commands are disabled.")}</p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (command.trim()) act('custom');
                }}
              >
                <div className="tool-row">
                  <input
                    aria-label={tr("Custom command")}
                    placeholder={tr("Run a custom command")}
                    value={command}
                    onChange={(e) => setCommand(e.target.value)}
                  />
                  <button disabled={busy || !command.trim()}>
                    <Play /> {tr("Run")}
                  </button>
                </div>
                {history.map((cmd) => (
                  <button className="recent" key={cmd} type="button" onClick={() => setCommand(cmd)}>
                    {cmd}
                  </button>
                ))}
              </form>
            ))}
        </div>
        {active && name && (
          <Output key={active} name={name} path={base + '/' + encodeURIComponent(active) + '/logs'} />
        )}
      </div>
    </div>
  );
}
