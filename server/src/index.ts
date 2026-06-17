import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { loadConfig, saveConfig, ProjectConfig } from './config';
import { GitService } from './git/gitService';
import { scanMigrationsDirectory, readMigrationContent } from './db/migrationsScanner';
import { createDriver } from './db/driverFactory';
import http from 'http';

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Helper to get project config by index or project ID (using index for simplicity)
function getProject(indexStr: string): ProjectConfig {
  const configs = loadConfig();
  const index = parseInt(indexStr, 10);
  if (isNaN(index) || index < 0 || index >= configs.length) {
    throw new Error('Project not found');
  }
  return configs[index];
}

// 1. Projects Management
app.get('/api/projects', (req, res) => {
  try {
    const configs = loadConfig();
    res.json(configs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', (req, res) => {
  try {
    const configs = loadConfig();
    const newProject: ProjectConfig = req.body;
    
    if (!newProject.projectName || !newProject.gitRepoPath || !newProject.migrationsPath || !newProject.environments) {
      return res.status(400).json({ error: 'Missing required project parameters' });
    }
    
    configs.push(newProject);
    saveConfig(configs);
    res.status(201).json(configs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Git Operations
app.get('/api/projects/:id/git/status', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    
    if (!(await gitService.isRepo())) {
      return res.status(400).json({ error: 'Path is not a valid git repository' });
    }

    const status = await gitService.getStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/git/branches', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    
    const targetBranch = (req.query.target as string) || 'main';
    const branches = await gitService.getBranches(targetBranch);
    res.json(branches);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/checkout', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { branch } = req.body;

    if (!branch) {
      return res.status(400).json({ error: 'Branch name is required' });
    }

    await gitService.checkout(branch);
    res.json({ message: `Successfully checked out branch ${branch}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/git/diff', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: 'Both "from" and "to" parameters are required' });
    }

    const diff = await gitService.getDiff(from as string, to as string);
    res.json({ diff });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Database Migration Operations
app.get('/api/projects/:id/db/migrations', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const localMigrations = scanMigrationsDirectory(project.migrationsPath);
    
    const environmentsStatus: Record<string, any[]> = {};

    // Get applied migrations from each environment database
    for (const [envName, envConfig] of Object.entries(project.environments)) {
      const driver = createDriver(envConfig.db);
      try {
        const connected = await driver.connect(envConfig.db.connectionString);
        if (connected) {
          const applied = await driver.getAppliedMigrations();
          environmentsStatus[envName] = applied;
        } else {
          environmentsStatus[envName] = [];
        }
      } catch (err) {
        console.error(`Failed to get migrations for environment ${envName}:`, err);
        environmentsStatus[envName] = [];
      } finally {
        await driver.disconnect();
      }
    }

    // Merge status information: for each local migration, check its status in all environments
    const migrationMatrix = localMigrations.map(local => {
      const envs: Record<string, { status: 'applied' | 'pending' | 'failed'; appliedAt?: Date }> = {};
      
      for (const envName of Object.keys(project.environments)) {
        const appliedList = environmentsStatus[envName] || [];
        const matched = appliedList.find(a => a.id === local.id);
        
        if (matched) {
          envs[envName] = {
            status: matched.status,
            appliedAt: matched.appliedAt
          };
        } else {
          envs[envName] = {
            status: 'pending'
          };
        }
      }

      return {
        id: local.id,
        name: local.name,
        fileName: local.fileName,
        type: local.type,
        environments: envs
      };
    });

    res.json(migrationMatrix);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/db/migrations/apply', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const { migrationId, environment } = req.body;

    if (!migrationId || !environment) {
      return res.status(400).json({ error: 'migrationId and environment are required' });
    }

    const envConfig = project.environments[environment];
    if (!envConfig) {
      return res.status(400).json({ error: `Environment ${environment} not found` });
    }

    const localMigrations = scanMigrationsDirectory(project.migrationsPath);
    const migration = localMigrations.find(m => m.id === migrationId);

    if (!migration) {
      return res.status(404).json({ error: `Migration file for ID ${migrationId} not found` });
    }

    const content = readMigrationContent(migration.filePath);
    const driver = createDriver(envConfig.db);

    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: `Failed to connect to environment database: ${environment}` });
    }

    try {
      await driver.applyMigration(migrationId, content);
      res.json({ message: `Migration ${migrationId} applied successfully to ${environment}` });
    } catch (err: any) {
      res.status(500).json({ error: `Migration execution failed: ${err.message}` });
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Schema Summaries
app.get('/api/projects/:id/db/schema/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envName = req.params.env;
    const envConfig = project.environments[envName];

    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${envName} not found` });
    }

    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);

    if (!connected) {
      return res.status(500).json({ error: `Failed to connect to environment database: ${envName}` });
    }

    try {
      const summary = await driver.getSchemaSummary();
      res.json(summary);
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Environment Health Monitoring
app.get('/api/projects/:id/health', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const healthResults: Record<string, any> = {};

    for (const [envName, envConfig] of Object.entries(project.environments)) {
      const startDb = Date.now();
      let dbConnected = false;
      let dbLatency = 0;
      let dbError = null;

      const driver = createDriver(envConfig.db);
      try {
        dbConnected = await driver.connect(envConfig.db.connectionString);
        dbLatency = Date.now() - startDb;
      } catch (err: any) {
        dbError = err.message;
      } finally {
        await driver.disconnect();
      }

      let apiStatus = 'N/A';
      let apiLatency = 0;

      if (envConfig.apiUrl) {
        const startApi = Date.now();
        try {
          const fetchPromise = fetch(envConfig.apiUrl, { method: 'HEAD' });
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), 2000)
          );
          
          await Promise.race([fetchPromise, timeoutPromise]);
          apiStatus = 'healthy';
          apiLatency = Date.now() - startApi;
        } catch (err) {
          apiStatus = 'unreachable';
        }
      }

      healthResults[envName] = {
        db: {
          connected: dbConnected,
          latencyMs: dbLatency,
          error: dbError
        },
        api: {
          status: apiStatus,
          latencyMs: apiLatency
        }
      };
    }

    res.json(healthResults);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(port, () => {
  console.log(`Mission Control backend running on http://localhost:${port}`);
});
