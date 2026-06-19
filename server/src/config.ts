import * as fs from 'fs';
import * as path from 'path';

export interface DbConfig {
  type: 'postgres' | 'mysql' | 'mongodb';
  connectionString: string;
}

export interface Environment {
  name: string; // e.g. 'local', 'staging', 'production'
  db: DbConfig;
  apiUrl?: string;
}

export interface WebhookConfig {
  name: string;
  url: string;
  triggerOn: 'migration_success' | 'branch_checkout';
}

export interface ProjectConfig {
  projectName: string;
  gitRepoPath: string; // absolute local path to git repository
  migrationsPath: string; // absolute path to migrations folder
  environments: Record<string, Environment>; // 'local' | 'staging' | 'production'
  gitProvider?: 'github' | 'gitlab' | 'none';
  repoOwner?: string;
  repoName?: string;
  gitToken?: string;
  webhooks?: WebhookConfig[];
}

const CONFIG_FILE_PATH = path.join(__dirname, '..', '..', 'config.json');

const DEFAULT_CONFIG: ProjectConfig[] = [
  {
    projectName: "Demo Project",
    gitRepoPath: path.resolve(__dirname, '..', '..'),
    migrationsPath: path.resolve(__dirname, '..', '..', 'supabase', 'migrations'),
    environments: {
      local: {
        name: "local",
        db: {
          type: "postgres",
          connectionString: "postgresql://postgres:postgres@localhost:54322/postgres"
        },
        apiUrl: "http://localhost:54321"
      },
      staging: {
        name: "staging",
        db: {
          type: "postgres",
          connectionString: "postgresql://postgres:postgres@localhost:54323/postgres"
        },
        apiUrl: "https://staging.api.example.com"
      },
      production: {
        name: "production",
        db: {
          type: "postgres",
          connectionString: "postgresql://postgres:postgres@localhost:54324/postgres"
        },
        apiUrl: "https://api.example.com"
      }
    }
  }
];

export function maskToken(token?: string): string {
  if (!token) return '';
  if (token.length <= 8) return '********';
  return `${token.substring(0, 4)}****${token.substring(token.length - 4)}`;
}

export function isMasked(token?: string): boolean {
  if (!token) return false;
  return token.includes('****');
}

export function validatePath(p: string): boolean {
  try {
    const resolved = path.resolve(p);
    // Simple check: path must exist and must be an absolute path
    return fs.existsSync(resolved) && path.isAbsolute(resolved);
  } catch {
    return false;
  }
}

export function loadConfig(): ProjectConfig[] {
  try {
    if (fs.existsSync(CONFIG_FILE_PATH)) {
      const content = fs.readFileSync(CONFIG_FILE_PATH, 'utf-8');
      return JSON.parse(content);
    }
  } catch (err) {
    console.error('Failed to parse config.json, using defaults:', err);
  }
  
  // Write default config if not existing
  saveConfig(DEFAULT_CONFIG);
  return DEFAULT_CONFIG;
}

export function saveConfig(config: ProjectConfig[]): void {
  try {
    fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(config, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save config.json:', err);
  }
}

