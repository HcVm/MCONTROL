import { tr, matchesText, setLanguage, useLanguage } from '../language';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, BookOpen, Box, Cable, Check, ChevronDown, Database, GitBranch, Layers,
  Menu, Package, Plus, Rocket, RotateCcw, ScrollText, Search, Settings, SlidersHorizontal,
  Terminal, X, type LucideIcon,
} from 'lucide-react';

interface SidebarProps {
  projects: { projectName: string }[];
  activeProjectIndex: number;
  setActiveProjectIndex: (index: number) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onAddProjectClick: () => void;
}

const groups: { title: string; items: [string, string, LucideIcon][] }[] = [
  { title: 'Workspace', items: [
    ['environments', 'Environments', Activity],
    ['git', 'Git Pipeline', GitBranch],
    ['tasks', 'Tasks Console', Terminal],
    ['unifiedlogs', 'Unified Logs', ScrollText],
  ] },
  { title: 'Infrastructure', items: [
    ['dbexplorer', 'DB Explorer', Database],
    ['migrations', 'Migrations', Layers],
    ['env', 'Env Editor', SlidersHorizontal],
    ['packages', 'Packages', Package],
    ['docker', 'Docker', Box],
    ['webhooks', 'Webhooks', Cable],
  ] },
  { title: 'Tools', items: [
    ['initializr', 'Initializer', Rocket],
    ['blueprint', 'Manual', BookOpen],
    ['settings', 'Settings', Settings],
  ] },
];

export function Sidebar({ projects, activeProjectIndex, setActiveProjectIndex, activeTab, setActiveTab, onAddProjectClick }: SidebarProps) {
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const items = groups.flatMap(group => group.items);
  const matches = items.filter(([, label]) => matchesText(tr(label),filter) || matchesText(label,filter));
  const active = items.find(([id]) => id === activeTab);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key === 'Escape' && (open || document.activeElement === search.current)) {
        setOpen(false);
        setFilter('');
        if (open) toggle.current?.focus();
        else search.current?.blur();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (window.matchMedia('(max-width: 820px)').matches) setOpen(true);
        requestAnimationFrame(() => search.current?.select());
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [open]);

  function choose(id: string) {
    setActiveTab(id);
    setFilter('');
    setOpen(false);
    search.current?.blur();
    if (open) toggle.current?.focus();
  }

  return (
    <aside className="sidebar">
      <div className="brand-row">
        <button className="mc-brand" onClick={() => choose('environments')}>
          <Activity size={22} strokeWidth={2.6} /> MCONTROL
        </button>
        <button ref={toggle} className="mobile-toggle" aria-expanded={open} aria-controls="workspace-menu"
          onClick={() => setOpen(!open)}>
          {active && tr(active[1])} {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      <div id="workspace-menu" className={open ? 'workspace-menu open' : 'workspace-menu'}>
        <div className="project-switch">
          <label>
            <Box size={17} />
            <select aria-label={tr("Active project")} value={activeProjectIndex} disabled={!projects.length}
              onChange={e => setActiveProjectIndex(Number(e.target.value))}>
              {!projects.length && <option>{tr("No project")}</option>}
              {projects.map((project, index) => <option key={index} value={index}>{project.projectName}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          <button title={tr("Add project")} aria-label={tr("Add project")} onClick={() => {
            setOpen(false);
            onAddProjectClick();
          }}><Plus size={17} /></button>
        </div>
        <div className="language-switch" role="group" aria-label={tr('Language selector')}>
          <button type="button" lang="en" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>English</button>
          <button type="button" lang="es" aria-pressed={language==='es'} onClick={()=>setLanguage('es')}>Español</button>
        </div>
        <label className="nav-search">
          <Search size={15} />
          <input ref={search} type="search" placeholder={tr("Search tools")} aria-label={tr("Find a tool")} value={filter}
            onChange={e => setFilter(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && matches.length) choose(matches[0][0]); }} />
          {!filter && <kbd>Ctrl K</kbd>}
        </label>
        <nav aria-label={tr("Workspace tools")}>
          {groups.map(group => {
            const visible = group.items.filter(item => matches.includes(item));
            if (!visible.length) return null;
            return <div key={group.title} className="tool-group">
              <h3>{tr(group.title)}</h3>
              {visible.map(([id, label, Icon]) => (
                <button key={id} aria-current={activeTab === id ? 'page' : undefined} onClick={() => choose(id)}>
                  <Icon size={17} />{tr(label)}
                  {activeTab === id && <Check size={14} className="nav-check" />}
                </button>
              ))}
            </div>;
          })}
          {!matches.length && <p role="status">{tr("No matching tools")}</p>}
        </nav>
        {import.meta.env.VITE_DEMO === '1' &&
          <button className="reset-demo" onClick={() => window.location.reload()}>
            <RotateCcw size={15} /> {tr("Reset demo")}
          </button>}
      </div>
    </aside>
  );
}
