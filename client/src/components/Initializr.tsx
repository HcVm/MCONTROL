import React, { useState } from 'react';

interface InitializrProps {
  onProjectGenerated: () => Promise<void>;
}

type LanguageType = 'typescript' | 'python' | 'go' | 'rust' | 'csharp' | 'java' | 'ruby';
type TemplateType = 'react' | 'express' | 'next' | 'nest' | 'vue' | 'fastapi' | 'django' | 'flask' | 'fiber' | 'gin' | 'axum' | 'actix' | 'dotnet' | 'springboot' | 'rails';

export const Initializr: React.FC<InitializrProps> = ({ onProjectGenerated }) => {
  const [projectName, setProjectName] = useState('');
  const [outputPath, setOutputPath] = useState('');
  const [language, setLanguage] = useState<LanguageType>('typescript');
  const [template, setTemplate] = useState<TemplateType>('react');
  const [dbType, setDbType] = useState<'postgres' | 'mysql' | 'mongodb' | 'sqlite'>('postgres');
  const [autoInitGit, setAutoInitGit] = useState(true);
  const [gitBranchFormat, setGitBranchFormat] = useState<'single' | 'triple'>('single');

  const [generating, setGenerating] = useState(false);
  const [consoleLog, setConsoleLog] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState('');

  // Handle template options matching selected language
  const handleLangChange = (lang: LanguageType) => {
    setLanguage(lang);
    if (lang === 'typescript') setTemplate('react');
    else if (lang === 'python') setTemplate('fastapi');
    else if (lang === 'go') setTemplate('fiber');
    else if (lang === 'rust') setTemplate('axum');
    else if (lang === 'csharp') setTemplate('dotnet');
    else if (lang === 'java') setTemplate('springboot');
    else if (lang === 'ruby') setTemplate('rails');
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName || !outputPath) return;

    setGenerating(true);
    setSuccessMsg('');
    setConsoleLog([`Initializing scaffolder engine for project: ${projectName}...`]);

    try {
      setTimeout(() => {
        setConsoleLog(prev => [...prev, `Resolving target directory: ${outputPath}`]);
      }, 300);

      setTimeout(() => {
        setConsoleLog(prev => [...prev, `Writing dependency manifests for Language: ${language} ...`]);
      }, 700);

      setTimeout(() => {
        setConsoleLog(prev => [...prev, `Injecting Starter migrations inside local database folders...`]);
      }, 1000);

      const res = await fetch('http://localhost:5000/api/initializr/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName,
          outputPath,
          language,
          template,
          dbType,
          autoInitGit,
          gitBranchFormat
        })
      });

      const data = await res.json();

      if (res.ok) {
        setTimeout(async () => {
          setConsoleLog(prev => [...prev, `Auto-initializing Git repository...`, `Scaffolding completed!`, `Registering target: ${projectName} inside Mission Control...`]);
          setSuccessMsg(`Project ${projectName} generated and tracked successfully!`);
          setGenerating(false);
          await onProjectGenerated();
        }, 1500);
      } else {
        setConsoleLog(prev => [...prev, `Error: ${data.error || 'Failed to generate project'}`]);
        setGenerating(false);
      }
    } catch (err) {
      setConsoleLog(prev => [...prev, `Network error connecting to generator service.`]);
      setGenerating(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Dimension Initializr</h2>
          <p style={styles.subtitle}>Bootstrap and scaffold new targets with database migrations and git auto-tracking</p>
        </div>
      </div>

      <div style={styles.layout}>
        {/* Scaffolder settings Form */}
        <form onSubmit={handleGenerate} className="glass-panel" style={styles.form}>
          <h3 style={styles.formTitle}>Target Blueprint</h3>

          <div style={styles.formGroup}>
            <label style={styles.label}>Project Name</label>
            <input
              type="text"
              required
              placeholder="e.g. ecommerce-service"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              style={styles.input}
              disabled={generating}
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Output Folder Location (Absolute Local Path)</label>
            <input
              type="text"
              required
              placeholder="e.g. D:\PROYECTS\ecommerce-service"
              value={outputPath}
              onChange={(e) => setOutputPath(e.target.value)}
              style={styles.input}
              disabled={generating}
            />
          </div>

          <div style={styles.formRow}>
            <div style={{ ...styles.formGroup, flex: 1 }}>
              <label style={styles.label}>Language / Platform</label>
              <select
                value={language}
                onChange={(e) => handleLangChange(e.target.value as any)}
                style={styles.select}
                disabled={generating}
              >
                <option value="typescript">TypeScript / Node.js</option>
                <option value="python">Python</option>
                <option value="go">Go (Golang)</option>
                <option value="rust">Rust</option>
                <option value="csharp">C# (.NET Core)</option>
                <option value="java">Java</option>
                <option value="ruby">Ruby</option>
              </select>
            </div>

            <div style={{ ...styles.formGroup, flex: 1 }}>
              <label style={styles.label}>Template blueprint</label>
              <select
                value={template}
                onChange={(e) => setTemplate(e.target.value as any)}
                style={styles.select}
                disabled={generating}
              >
                {language === 'typescript' && (
                  <>
                    <option value="react">Vite + React SPA</option>
                    <option value="vue">Vite + Vue SPA</option>
                    <option value="next">Next.js SSR App</option>
                    <option value="nest">NestJS REST API</option>
                    <option value="express">Express REST API</option>
                  </>
                )}
                {language === 'python' && (
                  <>
                    <option value="fastapi">FastAPI Service</option>
                    <option value="django">Django REST API</option>
                    <option value="flask">Flask REST API</option>
                  </>
                )}
                {language === 'go' && (
                  <>
                    <option value="fiber">Go Fiber REST Web</option>
                    <option value="gin">Go Gin API</option>
                  </>
                )}
                {language === 'rust' && (
                  <>
                    <option value="axum">Rust Axum API</option>
                    <option value="actix">Rust Actix-web API</option>
                  </>
                )}
                {language === 'csharp' && <option value="dotnet">.NET Web API</option>}
                {language === 'java' && <option value="springboot">Spring Boot API</option>}
                {language === 'ruby' && <option value="rails">Rails API Boilerplate</option>}
              </select>
            </div>
          </div>

          <div style={styles.formRow}>
            <div style={{ ...styles.formGroup, flex: 1 }}>
              <label style={styles.label}>Database Engine Setup</label>
              <select
                value={dbType}
                onChange={(e) => setDbType(e.target.value as any)}
                style={styles.select}
                disabled={generating}
              >
                <option value="postgres">PostgreSQL / Supabase</option>
                <option value="mysql">MySQL / MariaDB</option>
                <option value="mongodb">MongoDB</option>
                <option value="sqlite">SQLite</option>
              </select>
            </div>

            <div style={{ ...styles.formGroup, flex: 1, justifyContent: 'flex-start' }}>
              <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '8px' }}>
                <input
                  type="checkbox"
                  checked={autoInitGit}
                  onChange={(e) => setAutoInitGit(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                  disabled={generating}
                />
                Auto Initialize Git Repo & Commit
              </label>
              {autoInitGit && (
                <select
                  value={gitBranchFormat}
                  onChange={(e) => setGitBranchFormat(e.target.value as any)}
                  style={styles.select}
                  disabled={generating}
                >
                  <option value="single">Single main Branch</option>
                  <option value="triple">Professional 3-Branch Strategy (dev ➔ pre ➔ main)</option>
                </select>
              )}
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ marginTop: '12px' }} disabled={generating}>
            {generating ? 'Scaffolding Project...' : '🚀 Generate Project & Track'}
          </button>
        </form>

        {/* Real-time console logs display */}
        <div className="glass-panel" style={styles.consoleContainer}>
          <h3 style={styles.consoleTitle}>Initializr Logs</h3>
          <div style={styles.consolePre}>
            {consoleLog.length > 0 ? (
              consoleLog.map((log, idx) => (
                <div key={idx} style={styles.consoleLine}>
                  <span style={{ color: 'var(--color-smoke)' }}>[{idx + 1}]</span> {log}
                </div>
              ))
            ) : (
              <span style={{ color: 'var(--color-smoke)' }}>Awaiting generation parameters...</span>
            )}
            
            {successMsg && (
              <div style={styles.successBlock}>
                ✨ {successMsg}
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
    padding: '40px',
    maxWidth: 'var(--page-max-width)',
    margin: '0 auto',
    fontFamily: 'var(--font-dm-sans)',
  },
  header: {
    marginBottom: '40px',
  },
  title: {
    fontSize: '2rem',
    fontWeight: 500,
    color: 'var(--color-paper)',
    fontFamily: 'var(--font-geist)',
  },
  subtitle: {
    color: 'var(--color-smoke)',
    fontSize: '15px',
    marginTop: '6px',
  },
  layout: {
    display: 'grid',
    gridTemplateColumns: 'var(--tool-columns, minmax(0, 1.2fr) minmax(0, 0.8fr))',
    gap: '32px',
  },
  form: {
    padding: '32px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    borderRadius: 'var(--radius-cards)',
  },
  formTitle: {
    fontSize: '1.25rem',
    fontWeight: 500,
    fontFamily: 'var(--font-geist)',
    color: 'var(--color-paper)',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  formRow: {
    display: 'flex',
    gap: '20px',
  },
  label: {
    fontSize: '13px',
    fontWeight: 500,
    color: 'var(--color-smoke)',
  },
  input: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)',
    color: 'var(--color-bone)',
    padding: '12px 16px',
    fontSize: '15px',
    outline: 'none',
    width: '100%',
  },
  select: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.08)',
    borderRadius: 'var(--radius-inputs)',
    color: 'var(--color-bone)',
    padding: '12px 16px',
    fontSize: '15px',
    outline: 'none',
    cursor: 'pointer',
    width: '100%',
  },
  consoleContainer: {
    padding: '24px',
    borderRadius: 'var(--radius-cards)',
    display: 'flex',
    flexDirection: 'column',
    height: 'min-content',
    minHeight: '400px',
  },
  consoleTitle: {
    fontSize: '18px',
    fontWeight: 500,
    fontFamily: 'var(--font-geist)',
    marginBottom: '16px',
  },
  consolePre: {
    background: 'var(--color-void)',
    border: '1px solid rgba(229, 229, 229, 0.06)',
    borderRadius: '8px',
    padding: '16px',
    flexGrow: 1,
    overflowY: 'auto',
    fontFamily: 'var(--font-geist)',
    fontSize: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  consoleLine: {
    color: '#34d399', // terminal green
    lineHeight: '1.4',
  },
  successBlock: {
    marginTop: '16px',
    padding: '12px',
    background: 'rgba(52, 211, 153, 0.08)',
    border: '1px solid rgba(52, 211, 153, 0.2)',
    borderRadius: '8px',
    color: '#34d399',
    fontWeight: 500,
  },
};
