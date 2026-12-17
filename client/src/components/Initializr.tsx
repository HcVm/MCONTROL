import { useState } from 'react';
import { FolderTree, GitBranch, FileCode2, Database } from 'lucide-react';
import { Page } from './operations';
import { demo, message, request } from './operationsApi';
import './setup.css';
const languages: Record<string, [string, Record<string, string>, string]> = {
  typescript: [
    'TypeScript',
    { react: 'React + Vite', vue: 'Vue + Vite', express: 'Express', next: 'Next.js', nest: 'NestJS' },
    'package.json',
  ],
  python: ['Python', { fastapi: 'FastAPI', django: 'Django', flask: 'Flask' }, 'requirements.txt'],
  go: ['Go', { fiber: 'Fiber', gin: 'Gin' }, 'go.mod'],
  rust: ['Rust', { axum: 'Axum', actix: 'Actix Web' }, 'Cargo.toml'],
  csharp: ['C#', { dotnet: '.NET Web API' }, 'Project file'],
  java: ['Java', { springboot: 'Spring Boot' }, 'pom.xml'],
  ruby: ['Ruby', { rails: 'Rails' }, 'Gemfile'],
};
export function Initializr({ onProjectGenerated }: { onProjectGenerated: () => Promise<void> }) {
  const [name, setName] = useState(demo ? 'store-api' : '');
  const [path, setPath] = useState('');
  const [language, lang] = useState('typescript');
  const [template, choose] = useState('react');
  const [dbType, db] = useState('postgres');
  const [git, setGit] = useState('single');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [done, setDone] = useState('');
  const [title, templates, file] = languages[language];
  const manifest = language === 'csharp' ? (name || 'project') + '.csproj' : file;
  const outputPath = demo ? '/demo/' + name : path.trim();
  async function submit() {
    if (busy) return;
    setBusy(true);
    setIssue('');
    setDone('');
    try {
      if (demo) {
        setDone('Preview ready. No files were written.');
        return;
      }
      if (!confirm('Generate ' + name + ' in ' + outputPath + ' and register it in MCONTROL?')) return;
      const data = await request<{ warning?: string }>('http://localhost:5000/api/initializr/generate', {
        projectName: name,
        outputPath,
        language,
        template,
        dbType,
        autoInitGit: git !== 'none',
        gitBranchFormat: git === 'none' ? 'single' : git,
      });
      setDone(name + ' registered. ' + (data.warning || 'Select it from the project menu.'));
      await onProjectGenerated();
    } catch (e) {
      setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Initializer" subtitle="New project" error={issue}>
      <div className="op-split setup">
        <form
          className="op-panel"
          onChange={() => {
            setDone('');
            setIssue('');
          }}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <fieldset disabled={busy}>
            <label>
              Project name
              <input
                required
                maxLength={64}
                value={name}
                placeholder="store-api"
                pattern="[a-zA-Z][a-zA-Z0-9_\-]*"
                title="Start with a letter. Use letters, digits, underscores or hyphens."
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {!demo && (
              <label>
                New or empty directory
                <input
                  required
                  value={path}
                  placeholder="Absolute path on the server"
                  onChange={(e) => setPath(e.target.value)}
                />
              </label>
            )}
            <label>
              Language
              <select
                value={language}
                onChange={(e) => {
                  lang(e.target.value);
                  choose(Object.keys(languages[e.target.value][1])[0]);
                }}
              >
                {Object.entries(languages).map(([v, [t]]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Template
              <select value={template} onChange={(e) => choose(e.target.value)}>
                {Object.entries(templates).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Database
              <select value={dbType} onChange={(e) => db(e.target.value)}>
                <option value="postgres">PostgreSQL</option>
                <option value="mysql">MySQL</option>
                <option value="mongodb">MongoDB</option>
              </select>
            </label>
            <label>
              Git branches
              <select value={git} onChange={(e) => setGit(e.target.value)}>
                <option value="none">Skip Git</option>
                <option value="single">main</option>
                <option value="triple">dev → pre → main</option>
              </select>
            </label>
            <button className="primary" disabled={busy || !name || !outputPath}>
              {busy ? 'Generating…' : demo ? 'Preview project' : 'Generate project'}
            </button>
          </fieldset>
        </form>
        <section className="op-panel">
          <h2>
            {templates[template]} · {title}
          </h2>
          <div className="op-line">
            <FolderTree />
            {outputPath || 'Select a directory'}
          </div>
          <div className="op-line">
            <FileCode2 />
            {manifest}
          </div>
          <div className="op-line">
            <Database />
            {dbType}
          </div>
          <div className="op-line">
            <GitBranch />
            {git === 'none' ? 'No repository' : git === 'single' ? 'main' : 'dev → pre → main'}
          </div>
          <pre>
            {[
              name || 'project',
              '├── .gitignore',
              '├── README.md',
              '├── ' + manifest,
              '└── supabase/migrations/',
            ].join('\n')}
          </pre>
          {demo && <p>Explore the templates here. File generation is available on a local server.</p>}
          {done && <p role="status">{done}</p>}
        </section>
      </div>
    </Page>
  );
}
