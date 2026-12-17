import {allowedOrigin,directLocal} from './access';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { loadConfig, saveConfig, ProjectConfig, isMasked, validatePath } from './config';
import { GitService } from './git/gitService';
import { GitProviderClient } from './git/gitProviderClient';
import { dispatchWebhook } from './webhooks/webhookDispatcher';
import { webhookListenerManager } from './webhooks/webhookListener';
import { scanMigrationsDirectory, readMigrationContent } from './db/migrationsScanner';
import { createDriver } from './db/driverFactory';
import { scaffoldProject } from './initializr/scaffolder';
import { listEnvFiles, readEnvVariables, saveEnvVariables } from './env/envService';
import { ProcessManager } from './process/processManager';
import simpleGit from 'simple-git';
import * as fs from 'fs';
import * as path from 'path';
import http from 'http';
import * as crypto from 'crypto';

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

interface ServerConfig {
  remoteAccessEnabled: boolean;
  remoteTokenHash: string;
}

const SERVER_CONFIG_PATH = path.join(__dirname, '..', '..', 'server_config.json');

function loadServerConfig(): ServerConfig {
  if (fs.existsSync(SERVER_CONFIG_PATH)) {
    try {
      const content = fs.readFileSync(SERVER_CONFIG_PATH, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed.remoteToken && !parsed.remoteTokenHash) {
        const hash = crypto.createHash('sha256').update(parsed.remoteToken).digest('hex');
        parsed.remoteTokenHash = hash;
        delete parsed.remoteToken;
        saveServerConfig(parsed);
      }
      return parsed;
    } catch {
      // ignore
    }
  }
  const secureToken = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(secureToken).digest('hex');
  const defaultConfig = { remoteAccessEnabled: false, remoteTokenHash: hash };
  saveServerConfig(defaultConfig);

  return defaultConfig;
}

function saveServerConfig(config: ServerConfig): void {
  fs.writeFileSync(SERVER_CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
}

app.use((req,res,next)=>{
  if (!allowedOrigin(req.headers.origin)) return res.status(403).json({error:'Client origin not allowed'});
  res.setHeader('Cache-Control','no-store');
  next();
});
app.use(cors({origin:true,exposedHeaders:['X-Mcontrol-Auth']}));
app.use(express.json());

const failedAttempts = new Map<string, { count: number; blockedUntil: number }>();

// Request Security Gateway Middleware
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const clientIp = req.ip || 'unknown';
  const blockInfo = failedAttempts.get(clientIp);
  if (blockInfo && blockInfo.blockedUntil > Date.now()) {
    const minsLeft = Math.ceil((blockInfo.blockedUntil - Date.now()) / 60000);
    return res.status(429).json({ error: `Too many failed remote attempts. IP blocked for ${minsLeft} more minutes.` });
  }

  const isLocal = directLocal(req.socket.remoteAddress,req.headers);
  
  if (isLocal) {
    return next();
  }

  if (/^\/api\/system\/(remote-config|tunnel)(?:\/|$)/i.test(req.path)) {
    return res.status(403).json({error:'Manage remote access from the local server only'});
  }
  const srvConfig = loadServerConfig();
  if (srvConfig.remoteAccessEnabled) {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const incomingHash = crypto.createHash('sha256').update(token).digest('hex');
      const storedHash = srvConfig.remoteTokenHash;
      
      const incomingBuffer = Buffer.from(incomingHash, 'hex');
      const storedBuffer = Buffer.from(storedHash, 'hex');
      
      if (incomingBuffer.length === storedBuffer.length && crypto.timingSafeEqual(incomingBuffer, storedBuffer)) {
        failedAttempts.delete(clientIp);
        return next();
      }
    }
    
    const current = failedAttempts.get(clientIp) || { count: 0, blockedUntil: 0 };
    current.count += 1;
    if (current.count >= 5) {
      current.blockedUntil = Date.now() + 15 * 60 * 1000;
    }
    failedAttempts.set(clientIp, current);
    
    res.setHeader('X-Mcontrol-Auth','required');
    return res.status(401).json({ error: 'Unauthorized: Invalid Remote Access Token' });
  }

  return res.status(403).json({ error: 'Forbidden: Remote access is disabled in Settings' });
});

// Remote Server configuration API
app.get('/api/system/remote-config', (req, res) => {
  try {
    const srvConfig = loadServerConfig();
    const os = require('os');
    const interfaces = os.networkInterfaces();
    let localIp = '127.0.0.1';
    
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          localIp = iface.address;
          break;
        }
      }
      if (localIp !== '127.0.0.1') break;
    }


    res.json({
      remoteAccessEnabled: srvConfig.remoteAccessEnabled,

      localIp,
      port
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/system/remote-config', (req, res) => {
  try {
    const { remoteAccessEnabled, regenerateToken } = req.body;
    const srvConfig = loadServerConfig();
    let plainToken = '';

    if (remoteAccessEnabled !== undefined) {
      if (remoteAccessEnabled === false) {
        tunnelServer?.close();
        tunnelServer=undefined;
        const pm=ProcessManager.getInstance();
        if(pm.getStatus(-1,['localtunnel'])[0]?.running) pm.stopScript(-1,'localtunnel');
      }
      srvConfig.remoteAccessEnabled = !!remoteAccessEnabled;
    }

    if (regenerateToken) {
      plainToken = crypto.randomBytes(32).toString('hex');
      srvConfig.remoteTokenHash = crypto.createHash('sha256').update(plainToken).digest('hex');
    }

    saveServerConfig(srvConfig);
    res.json({
      message: 'Server configurations updated successfully',
      remoteAccessEnabled: srvConfig.remoteAccessEnabled,
      remoteToken: plainToken || '••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Tunnel clients always enter through the remote authorization path.
let tunnelServer: http.Server | undefined;
app.post('/api/system/tunnel/start', async (req, res) => {
  try {
    if (!loadServerConfig().remoteAccessEnabled) return res.status(403).json({error:'Enable remote access first'});
    const pm = ProcessManager.getInstance();
    const logs = pm.getLogs(-1, 'localtunnel');
    const isRunning = logs.length > 0 && !logs[0]?.includes('Process is not running') && !logs[logs.length - 1]?.includes('Process exited');
    
    if (!isRunning) {
      if (tunnelServer && !tunnelServer.listening) return res.status(409).json({error:'Tunnel starting'});
      if (!tunnelServer) {
        const relay = http.createServer((request,response)=>{
          request.headers.forwarded='mcontrol-tunnel';
          app(request,response);
        });
        tunnelServer=relay;
        await new Promise<void>((resolve,reject)=>{
          relay.once('error',(error)=>{
            if(tunnelServer===relay) tunnelServer=undefined;
            reject(error);
          });
          relay.listen(0,'127.0.0.1',resolve);
        });
      }
      const address=tunnelServer.address();
      if(!address || typeof address==='string') throw new Error('Tunnel unavailable');
      pm.runScript(-1,path.resolve(__dirname),'localtunnel','npx localtunnel --local-host 127.0.0.1 --port '+address.port);
    }
    res.json({ message: 'Localtunnel daemon starting...' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/system/tunnel/stop', (req, res) => {
  try {
    const pm = ProcessManager.getInstance();
    tunnelServer?.close();
    tunnelServer = undefined;
    pm.stopScript(-1, 'localtunnel');
    res.json({ message: 'Localtunnel daemon stopped.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/system/tunnel/status', (req, res) => {
  try {
    const pm = ProcessManager.getInstance();
    const logs = pm.getLogs(-1, 'localtunnel');
    const isRunning = logs.length > 0 && !logs[0]?.includes('Process is not running') && !logs[logs.length - 1]?.includes('Process exited');
    
    let url = '';
    for (const log of logs) {
      const match = log.match(/your url is:\s*(https:\/\/[a-zA-Z0-9.-]+)/i);
      if (match) {
        url = match[1];
        break;
      }
    }
    
    res.json({
      running: isRunning,
      url,
      logs: logs.slice(-20)
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Helper to get project config by index or project ID (using index for simplicity)
function getProject(indexStr: string): ProjectConfig {
  const configs = loadConfig();
  const index = parseInt(indexStr, 10);
  if (isNaN(index) || index < 0 || index >= configs.length) {
    throw new Error('Project not found');
  }
  return configs[index];
}

function maskConfigs(configs: ProjectConfig[]): ProjectConfig[] {
  return configs.map(c => ({
    ...c,
    gitToken: c.gitToken ? '********' : undefined,
    environments: Object.fromEntries(Object.entries(c.environments).map(([name,env])=>[
      name,{...env, db:{...env.db,connectionString:'[redacted]'}}
    ])),
    webhooks:c.webhooks?.map(hook=>({...hook,url:'[redacted]'}))
  }));
}

// 1. Projects Management
app.get('/api/projects', (req, res) => {
  try {
    const configs = loadConfig();
    res.json(maskConfigs(configs));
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

    if (!validatePath(newProject.gitRepoPath) || !validatePath(newProject.migrationsPath)) {
      return res.status(400).json({ error: 'Repository or migrations path does not exist on disk' });
    }
    
    configs.push(newProject);
    saveConfig(configs);
    res.status(201).json(maskConfigs(configs));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/projects/:id', (req, res) => {
  try {
    const configs = loadConfig();
    const index = parseInt(req.params.id, 10);
    if (isNaN(index) || index < 0 || index >= configs.length) {
      return res.status(404).json({ error: 'Project not found' });
    }
    const updatedProject: ProjectConfig = req.body;

    if (!validatePath(updatedProject.gitRepoPath) || !validatePath(updatedProject.migrationsPath)) {
      return res.status(400).json({ error: 'Repository or migrations path does not exist on disk' });
    }

    const oldProject = configs[index];
    if (updatedProject.gitToken && isMasked(updatedProject.gitToken)) {
      updatedProject.gitToken = oldProject.gitToken;
    }

    for(const [key,env] of Object.entries(updatedProject.environments)){
      if(env.db.connectionString==='[redacted]'){
        const old = oldProject.environments[key];
        if(!old || old.db.type!==env.db.type) return res.status(400).json({error:'Provide a new connection string'});
        env.db.connectionString=old.db.connectionString;
      }
    }
    for(const hook of updatedProject.webhooks??[]){
      if(hook.url==='[redacted]'){
        const matches=oldProject.webhooks?.filter(h=>h.name===hook.name && h.triggerOn===hook.triggerOn);
        if(matches?.length!==1) return res.status(400).json({error:'Provide a webhook URL'});
        hook.url=matches[0].url;
      }
    }
    configs[index] = updatedProject;
    saveConfig(configs);
    res.json(maskConfigs(configs));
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
    
    // Enrich with GitHub/GitLab remote branch checks
    const providerClient = new GitProviderClient(
      project.gitProvider || 'none',
      project.repoOwner || '',
      project.repoName || '',
      project.gitToken
    );
    
    const branchNames = branches.map(b => b.name);
    const enrichedMetadata = await providerClient.getEnrichedMetadata(branchNames);
    
    const mergedBranches = branches.map(b => ({
      ...b,
      remoteMeta: enrichedMetadata[b.name] || { branchName: b.name, ciStatus: 'none' }
    }));
    
    res.json(mergedBranches);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/git/pulls', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const providerClient = new GitProviderClient(
      project.gitProvider || 'none',
      project.repoOwner || '',
      project.repoName || '',
      project.gitToken
    );
    const pulls = await providerClient.getOpenPullRequests();
    res.json(pulls);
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

app.post('/api/projects/:id/git/branches', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { name, startPoint } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Branch name is required' });
    }

    await gitService.createBranch(name, startPoint);
    res.json({ message: `Successfully created and checked out branch ${name}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/projects/:id/git/branches/:branchName', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { branchName } = req.params;
    const { force } = req.query;

    await gitService.deleteBranch(branchName, force === 'true');
    res.json({ message: `Successfully deleted branch ${branchName}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/push', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { branch } = req.body;

    if (!branch) {
      return res.status(400).json({ error: 'Branch name is required' });
    }

    await gitService.pushBranch(branch);
    res.json({ message: `Successfully pushed branch ${branch} to remote` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/fetch', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);

    await gitService.fetchRemote();
    res.json({ message: 'Successfully fetched remote references' });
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
    
    const environmentsStatus: Record<string, any[] | null> = {};

    // Get applied migrations from each environment database
    for (const [envName, envConfig] of Object.entries(project.environments)) {
      const driver = createDriver(envConfig.db);
      try {
        const connected = await driver.connect(envConfig.db.connectionString);
        if (connected) {
          const applied = await driver.getAppliedMigrations();
          environmentsStatus[envName] = applied;
        } else {
          environmentsStatus[envName] = null;
        }
      } catch (err) {
        console.error(`Failed to get migrations for environment ${envName}:`, err);
        environmentsStatus[envName] = null;
      } finally {
        await driver.disconnect();
      }
    }

    // Merge status information: for each local migration, check its status in all environments
    const migrationMatrix = localMigrations.map(local => {
      const envs: Record<string, { status: 'applied' | 'pending' | 'failed' | 'unavailable'; appliedAt?: Date }> = {};
      
      for (const envName of Object.keys(project.environments)) {
        const appliedList = environmentsStatus[envName];
        if (!appliedList) {
          envs[envName] = {status:'unavailable'};
          continue;
        }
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
      
      // Dispatch Webhooks asynchronously
      if (project.webhooks && project.webhooks.length > 0) {
        const payload = {
          projectName: project.projectName,
          timestamp: new Date().toISOString(),
          event: 'migration_success' as const,
          details: {
            environment,
            migrationId,
            status: 'success' as const
          }
        };
        for (const wh of project.webhooks) {
          if (wh.triggerOn === 'migration_success') {
            dispatchWebhook(wh.url, payload).catch(console.error);
          }
        }
      }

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
          const response = await fetch(envConfig.apiUrl, { method: 'HEAD', signal: AbortSignal.timeout(2000) });
          apiStatus = response.ok ? 'healthy' : 'unreachable';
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

app.post('/api/projects/:id/db/test-connection', async (req, res) => {
  try {
    const { dbConfig } = req.body;
    if (!dbConfig || !dbConfig.type || !dbConfig.connectionString) {
      return res.status(400).json({ error: 'dbConfig type and connectionString are required' });
    }
    const driver = createDriver(dbConfig);
    const start = Date.now();
    const connected = await driver.connect(dbConfig.connectionString);
    const latency = Date.now() - start;
    await driver.disconnect();
    
    if (connected) {
      res.json({ success: true, latencyMs: latency });
    } else {
      res.status(500).json({ success: false, error: 'Database driver connection rejected' });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/projects/:id/db/migrations/:migrationId/content', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const localMigrations = scanMigrationsDirectory(project.migrationsPath);
    const migration = localMigrations.find(m => m.id === req.params.migrationId);
    
    if (!migration) {
      return res.status(404).json({ error: 'Migration file not found' });
    }
    
    const content = readMigrationContent(migration.filePath);
    res.json({ content });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/initializr/generate', (req, res) => {
  try {
    const { projectName, outputPath, language, template, dbType, autoInitGit, gitBranchFormat } = req.body;
    
    if (!projectName || !outputPath || !language || !template || !dbType) {
      return res.status(400).json({ error: 'Missing required scaffolding options' });
    }

    if(!['postgres','mysql','mongodb'].includes(dbType))return res.status(400).json({error:'Unsupported driver'});
    const warning = scaffoldProject({
      projectName,
      outputPath,
      language,
      template,
      dbType,
      autoInitGit: !!autoInitGit,
      gitBranchFormat
    });

    const configs = loadConfig();
    const resolvedMigrations = path.join(outputPath, 'supabase', 'migrations');
    
    let connectionString = 'postgresql://postgres:postgres@localhost:54322/postgres';
    if (dbType === 'mysql') connectionString = 'mysql://root:password@localhost:3306/db';
    if (dbType === 'mongodb') connectionString = 'mongodb://localhost:27017/db';

    const newTarget: ProjectConfig = {
      projectName,
      gitRepoPath: outputPath,
      migrationsPath: resolvedMigrations,
      gitProvider: 'none',
      environments: {
        local: {
          name: 'local',
          db: { type: dbType, connectionString },
          apiUrl: 'http://localhost:8000'
        }
      }
    };

    configs.push(newTarget);
    saveConfig(configs);

    res.status(201).json({ message: 'Scaffolded and registered successfully', warning, configs:maskConfigs(configs) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Environment Variables (.env) Management
app.get('/api/projects/:id/env', (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envFiles = listEnvFiles(project.gitRepoPath);
    const result = envFiles.map(filePath => {
      const fileName = path.basename(filePath);
      const variables = readEnvVariables(filePath);
      return { fileName, filePath, variables };
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/env', (req, res) => {
  try {
    const project = getProject(req.params.id);
    const { fileName, variables } = req.body;
    if (!fileName || !variables) {
      return res.status(400).json({ error: 'fileName and variables are required' });
    }
    if (typeof fileName !== 'string' || !/^\.env[\w.-]*$/.test(fileName) ||
        typeof variables !== 'object' || Array.isArray(variables) ||
        Object.entries(variables).some(([k,v]) => !/^[\w.-]+$/.test(k) || typeof v !== 'string' || /[\r\n]/.test(v))) {
      return res.status(400).json({error:'Invalid environment file name or variable.'});
    }
    const targetPath = path.join(project.gitRepoPath, fileName);
    if (fs.existsSync(targetPath) && !fs.lstatSync(targetPath).isFile()) {
      return res.status(400).json({error:'Select a regular environment file.'});
    }
    if ((req.body.create && fs.existsSync(targetPath)) ||
        (req.body.previous && (!fs.existsSync(targetPath) ||
          JSON.stringify(readEnvVariables(targetPath)) !== JSON.stringify(req.body.previous)))) {
      return res.status(409).json({error:'File changed on disk. Review your changes and refresh before saving.'});
    }
    // Path traversal validation
    const resolved = path.resolve(targetPath);
    if (!resolved.startsWith(path.resolve(project.gitRepoPath))) {
      return res.status(403).json({ error: 'Access denied: path traversal detected' });
    }
    saveEnvVariables(resolved, variables);
    res.json({ message: `Successfully saved env file ${fileName}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/env/audit', (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envFiles = listEnvFiles(project.gitRepoPath);
    
    // 1. Check Git ignore status
    let gitIgnored = false;
    let gitignoreExists = false;
    const gitignorePath = path.join(project.gitRepoPath, '.gitignore');
    if (fs.existsSync(gitignorePath)) {
      gitignoreExists = true;
      const content = fs.readFileSync(gitignorePath, 'utf8');
      const lines = content.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
      
      gitIgnored = lines.some(line => {
        const regexPattern = line
          .replace(/\./g, '\\.')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.');
        const regex = new RegExp(`^${regexPattern}$`);
        return regex.test('.env') || line === '.env' || line.includes('.env');
      });
    }

    // 2. Load all variables and extract keys
    const profiles = envFiles.map(filePath => {
      const fileName = path.basename(filePath);
      const variables = readEnvVariables(filePath);
      return { fileName, variables };
    });

    const allKeysSet = new Set<string>();
    profiles.forEach(p => {
      Object.keys(p.variables).forEach(k => allKeysSet.add(k));
    });
    const allKeys = Array.from(allKeysSet);

    // 3. Find missing keys per profile
    const parityMismatches: Array<{ key: string; missingIn: string[] }> = [];
    allKeys.forEach(key => {
      const missingIn: string[] = [];
      profiles.forEach(p => {
        if (p.variables[key] === undefined) {
          missingIn.push(p.fileName);
        }
      });
      if (missingIn.length > 0) {
        parityMismatches.push({ key, missingIn });
      }
    });

    // 4. Security Alerts Heuristics
    const securityAlerts: Array<{ key: string; file: string; type: 'warning' | 'critical'; message: string }> = [];
    const sensitiveKeyPatterns = ['PASS', 'SECRET', 'KEY', 'TOKEN', 'CREDENTIAL', 'AUTH', 'SSH', 'PRIVATE', 'CERT', 'SIGNATURE'];
    
    profiles.forEach(p => {
      Object.entries(p.variables).forEach(([key, value]) => {
        const upperKey = key.toUpperCase();
        const isSensitiveKey = sensitiveKeyPatterns.some(pat => upperKey.includes(pat));
        if (isSensitiveKey && value) {
          const lowerVal = value.toLowerCase();
          const isTrivial = ['123', 'root', 'admin', 'password', 'secret', 'temp', 'test', 'qwerty', 'null', 'undefined'].some(t => lowerVal.includes(t)) || value.length < 5;
          if (isTrivial) {
            securityAlerts.push({
              key,
              file: p.fileName,
              type: 'critical',
              message: `Sensitive key ${key} contains a weak, predictable, or trivial value.`
            });
          } else {
            securityAlerts.push({
              key,
              file: p.fileName,
              type: 'warning',
              message: `Sensitive credential detected in plain text. Ensure this file is gitignored.`
            });
          }
        }
      });
    });

    res.json({
      gitignoreExists,
      gitIgnored,
      parityMismatches,
      securityAlerts,
      profiles: profiles.map(p => ({
        fileName: p.fileName,
        keys: Object.keys(p.variables)
      }))
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Git Extensions
app.get('/api/projects/:id/git/log', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const limit = parseInt(req.query.limit as string, 10) || 20;
    const history = await gitService.getLog(limit);
    res.json(history);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/pull', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    await gitService.pullBranch();
    res.json({ message: 'Successfully pulled changes from remote' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/commit', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { message, files } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Commit message is required' });
    }
    await gitService.commit(message, files);
    res.json({ message: 'Successfully committed changes' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Repository Cloning & Project Config Auto-Registration
app.post('/api/projects/clone', async (req, res) => {
  try {
    const { repoUrl, outputPath, projectName, dbType } = req.body;
    if (!repoUrl || !outputPath || !projectName) {
      return res.status(400).json({ error: 'repoUrl, outputPath, and projectName are required' });
    }

    if(typeof repoUrl!=='string'||!(/^(?:https?:\/\/|ssh:\/\/|git@)[^\s]+$/i.test(repoUrl))||!path.isAbsolute(outputPath)){
      return res.status(400).json({error:'Use an HTTP(S) or SSH Git URL and an absolute destination path.'});
    }
    const resolvedOutput = path.resolve(outputPath);
    
    // Create directory if not exists
    if (!fs.existsSync(resolvedOutput)) {
      fs.mkdirSync(resolvedOutput, { recursive: true });
    }
    
    const git = simpleGit(resolvedOutput);
    await git.clone(repoUrl, '.');
    
    const migrationsPath = path.join(resolvedOutput, 'supabase', 'migrations');
    if (!fs.existsSync(migrationsPath)) {
      fs.mkdirSync(migrationsPath, { recursive: true });
    }
    
    const configs = loadConfig();
    const newTarget: ProjectConfig = {
      projectName,
      gitRepoPath: resolvedOutput,
      migrationsPath,
      gitProvider: 'none',
      environments: {
        local: {
          name: 'local',
          db: { type: dbType || 'postgres', connectionString: dbType==='mysql'?'mysql://localhost:3306/db':dbType==='mongodb'?'mongodb://localhost:27017/db':'postgresql://postgres:postgres@localhost:54322/postgres' },
          apiUrl: 'http://localhost:8000'
        }
      }
    };
    
    configs.push(newTarget);
    saveConfig(configs);
    res.status(201).json({ message: 'Cloned and registered successfully', configs: maskConfigs(configs) });
  } catch (err: any) {
    res.status(500).json({ error: `Cloning failed: ${err.message}` });
  }
});

// 9. Visual SQL Migration Creation
app.post('/api/projects/:id/db/migrations/create', (req, res) => {
  try {
    const project = getProject(req.params.id);
    const { description, templateType } = req.body;
    if (!description) {
      return res.status(400).json({ error: 'Migration description is required' });
    }
    
    const sanitizedDesc = description.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const fileName = `${timestamp}_${sanitizedDesc}.sql`;
    const filePath = path.join(project.migrationsPath, fileName);
    
    let defaultContent = `-- Migration: ${description}\n`;
    if (templateType === 'create_table') {
      defaultContent += `CREATE TABLE IF NOT EXISTS example_table (\n  id SERIAL PRIMARY KEY,\n  created_at TIMESTAMP DEFAULT NOW()\n);\n`;
    } else if (templateType === 'add_column') {
      defaultContent += `ALTER TABLE example_table ADD COLUMN IF NOT EXISTS example_column VARCHAR(255);\n`;
    }
    
    if (!fs.existsSync(project.migrationsPath)) {
      fs.mkdirSync(project.migrationsPath, { recursive: true });
    }
    
    fs.writeFileSync(filePath, defaultContent, 'utf-8');
    res.json({ message: `Successfully created migration ${fileName}`, fileName, filePath });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Script Runner / Tasks Manager
app.get('/api/projects/:id/scripts', (req, res) => {
  try {
    const project = getProject(req.params.id);
    const availableScripts: Record<string, string> = {};
    
    // 1. Check package.json scripts
    const pkgPath = path.join(project.gitRepoPath, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        if (pkg.scripts) {
          Object.assign(availableScripts, pkg.scripts);
        }
      } catch {}
    }
    
    // 2. Add defaults if empty or generic
    if (Object.keys(availableScripts).length === 0) {
      if (fs.existsSync(path.join(project.gitRepoPath, 'requirements.txt'))) {
        availableScripts['install-deps'] = 'pip install -r requirements.txt';
        availableScripts['run-app'] = 'python app.py';
      } else if (fs.existsSync(path.join(project.gitRepoPath, 'go.mod'))) {
        availableScripts['install-deps'] = 'go mod download';
        availableScripts['run-app'] = 'go run main.go';
      } else {
        availableScripts['install-deps'] = 'npm install';
        availableScripts['run-app'] = 'npm start';
      }
    }
    
    const pm = ProcessManager.getInstance();
    const status = pm.getStatus(parseInt(req.params.id, 10), Object.keys(availableScripts));
    
    const response = Object.entries(availableScripts).map(([name, command]) => {
      const s = status.find(st => st.scriptName === name);
      return {
        name,
        command,
        running: s ? s.running : false,
        pid: s ? s.pid : undefined
      };
    });
    
    res.json(response);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/scripts/run', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const project = getProject(req.params.id);
    const { scriptName, command } = req.body;
    
    if (!scriptName || !command) {
      return res.status(400).json({ error: 'scriptName and command are required' });
    }
    
    const pm = ProcessManager.getInstance();
    pm.runScript(idx, project.gitRepoPath, scriptName, command);
    res.json({ message: `Successfully started script ${scriptName}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/scripts/custom', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const project = getProject(req.params.id);
    const { command } = req.body;
    
    if (!command) {
      return res.status(400).json({ error: 'command is required' });
    }

    const scriptName = `CLI: ${command.substring(0, 20)}${command.length > 20 ? '...' : ''}`;
    const pm = ProcessManager.getInstance();
    pm.runScript(idx, project.gitRepoPath, scriptName, command);
    res.json({ message: `Successfully launched task: ${scriptName}`, scriptName });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/scripts/stop', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const { scriptName } = req.body;
    if (!scriptName) {
      return res.status(400).json({ error: 'scriptName is required' });
    }
    const pm = ProcessManager.getInstance();
    pm.stopScript(idx, scriptName);
    res.json({ message: `Successfully stopped script ${scriptName}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/scripts/:name/logs', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const scriptName = req.params.name;
    const pm = ProcessManager.getInstance();
    const logs = pm.getLogs(idx, scriptName);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Measure busy time between samples. Windows reports zero for loadavg().
let previousCpu: { total: number; idle: number } | undefined;
let lastCpuLoad: number | null = null;

app.get('/api/system/diagnostics', async (req, res) => {
  try {
    const os = await import('os');
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memoryUsage = parseFloat(((usedMem / totalMem) * 100).toFixed(1));

    const cpus = os.cpus();
    const cpuCount = cpus.length;
    const sample = cpus.reduce((result, { times }) => {
      result.idle += times.idle;
      result.total += times.user + times.nice + times.sys + times.irq + times.idle;
      return result;
    }, { total: 0, idle: 0 });
    if (previousCpu && sample.total > previousCpu.total) {
      const idleRatio = (sample.idle - previousCpu.idle) / (sample.total - previousCpu.total);
      lastCpuLoad = Math.max(0, Math.min(100, Math.round((1 - idleRatio) * 1000) / 10));
    }
    previousCpu = sample;

    const sysUptime = os.uptime();
    const pm = ProcessManager.getInstance();
    const activeProcesses = pm.getActiveProcesses();

    res.json({
      cpuLoad: lastCpuLoad,
      cpuCount,
      memoryUsage,
      totalMemoryGB: parseFloat((totalMem / (1024 ** 3)).toFixed(1)),
      freeMemoryGB: parseFloat((freeMem / (1024 ** 3)).toFixed(1)),
      usedMemoryGB: parseFloat((usedMem / (1024 ** 3)).toFixed(1)),
      systemUptime: sysUptime,
      activeProcesses
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Database Data Explorer & Query Console
app.get('/api/projects/:id/db/tables/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envConfig = project.environments[req.params.env];
    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${req.params.env} not found` });
    }
    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: 'Failed to connect to database' });
    }
    try {
      const summary = await driver.getSchemaSummary();
      res.json(summary.tables.map(t => t.name));
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/db/query/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envConfig = project.environments[req.params.env];
    const { sql } = req.body;
    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${req.params.env} not found` });
    }
    if (!sql) {
      return res.status(400).json({ error: 'SQL query parameter is required' });
    }
    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: 'Failed to connect to database' });
    }
    try {
      const result = await driver.executeQuery(sql);
      res.json(result);
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 12. Fine-grained Uncommitted File Diff Inspector
app.get('/api/projects/:id/git/file-diff', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const file = req.query.file as string;
    if (!file) {
      return res.status(400).json({ error: 'File path parameter is required' });
    }
    const diff = await gitService.getFileDiff(file);
    res.json({ diff });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/stage-lines', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const { filePath, diffContent, selectedLineIndexes } = req.body;
    
    if (!filePath || !diffContent || !Array.isArray(selectedLineIndexes)) {
      return res.status(400).json({ error: 'Missing parameters' });
    }

    const lines = diffContent.split('\n');
    const patchLines: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('--- ') || line.startsWith('+++ ')) {
        patchLines.push(line);
      } else if (line.startsWith('@@')) {
        patchLines.push(line);
      } else if (line.startsWith('+')) {
        if (selectedLineIndexes.includes(i)) {
          patchLines.push(line);
        }
      } else if (line.startsWith('-')) {
        if (selectedLineIndexes.includes(i)) {
          patchLines.push(line);
        } else {
          patchLines.push(' ' + line.substring(1));
        }
      } else {
        patchLines.push(line);
      }
    }

    const patchText = patchLines.join('\n') + '\n';
    const tempPatchPath = path.join(project.gitRepoPath, `.mc-temp-${Date.now()}.patch`);
    fs.writeFileSync(tempPatchPath, patchText, 'utf8');

    const git = simpleGit(project.gitRepoPath);
    try {
      await git.raw(['apply', '--cached', '--recount', '--whitespace=nowarn', tempPatchPath]);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: `Failed to stage selected lines: ${err.message}` });
    } finally {
      if (fs.existsSync(tempPatchPath)) {
        fs.unlinkSync(tempPatchPath);
      }
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/git/file-content', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const file = req.query.file as string;
    if (!file) {
      return res.status(400).json({ error: 'File path parameter is required' });
    }
    const fullPath = path.join(project.gitRepoPath, file);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    res.json({ content });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 13. Git Merging & Conflict Resolution
app.post('/api/projects/:id/git/merge', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { branchName } = req.body;
    if (!branchName) {
      return res.status(400).json({ error: 'Branch name is required' });
    }
    const result = await gitService.mergeBranch(branchName);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/resolve-conflict', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { filePath, resolution } = req.body;
    if (!filePath || resolution === undefined) {
      return res.status(400).json({ error: 'filePath and resolution parameters are required' });
    }
    await gitService.resolveFileConflict(filePath, resolution);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 14. Database Explorer CRUD API
app.post('/api/projects/:id/db/insert/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envConfig = project.environments[req.params.env];
    const { table, data } = req.body;
    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${req.params.env} not found` });
    }
    if (!table || !data) {
      return res.status(400).json({ error: 'table and data parameters are required' });
    }
    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: 'Failed to connect to database' });
    }
    try {
      const row = await driver.insertRow(table, data);
      res.json({ success: true, row });
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/projects/:id/db/update/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envConfig = project.environments[req.params.env];
    const { table, keys, data } = req.body;
    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${req.params.env} not found` });
    }
    if (!table || !keys || !data) {
      return res.status(400).json({ error: 'table, keys, and data parameters are required' });
    }
    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: 'Failed to connect to database' });
    }
    try {
      const row = await driver.updateRow(table, keys, data);
      res.json({ success: true, row });
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/projects/:id/db/delete/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envConfig = project.environments[req.params.env];
    const { table, keys } = req.body;
    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${req.params.env} not found` });
    }
    if (!table || !keys) {
      return res.status(400).json({ error: 'table and keys parameters are required' });
    }
    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: 'Failed to connect to database' });
    }
    try {
      const result = await driver.deleteRow(table, keys);
      res.json({ success: true, affectedRows: result.affectedRows });
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 15. Dependency Manager API
app.get('/api/projects/:id/dependencies', (req, res) => {
  try {
    const project = getProject(req.params.id);
    const operation = ProcessManager.getInstance().packageStatus(Number(req.params.id));
    const packageJsonPath = path.join(project.gitRepoPath, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      return res.json({ operation, dependencies: {}, devDependencies: {} });
    }
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    res.json({
      operation,
      dependencies: packageJson.dependencies || {},
      devDependencies: packageJson.devDependencies || {}
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/dependencies/install', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const project = getProject(req.params.id);
    const { packageName, isDev } = req.body;
    if (typeof packageName !== 'string' || !/^(?:@[a-zA-Z0-9_][\w.-]*\/)?[a-zA-Z0-9_][\w.-]*(?:@[a-zA-Z0-9~^*][\w.+~-]*)?$/.test(packageName)) {
      return res.status(400).json({ error: 'Use one package name with an optional version or tag.' });
    }

    let pmCmd = 'npm install';
    if (fs.existsSync(path.join(project.gitRepoPath, 'pnpm-lock.yaml'))) {
      pmCmd = 'pnpm add';
    } else if (fs.existsSync(path.join(project.gitRepoPath, 'yarn.lock'))) {
      pmCmd = 'yarn add';
    }
    const fullCmd = `${pmCmd} ${isDev ? '-D' : ''} '${packageName}'`;

    const pm = ProcessManager.getInstance();
    pm.runScript(idx, project.gitRepoPath, 'dependency-install', fullCmd);
    res.json({ message: 'Installation started' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/dependencies/uninstall', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const project = getProject(req.params.id);
    const { packageName } = req.body;
    if (typeof packageName !== 'string' || !/^(?:@[a-zA-Z0-9_][\w.-]*\/)?[a-zA-Z0-9_][\w.-]*(?:@[a-zA-Z0-9~^*][\w.+~-]*)?$/.test(packageName)) {
      return res.status(400).json({ error: 'Use one package name with an optional version or tag.' });
    }

    let pmCmd = 'npm uninstall';
    if (fs.existsSync(path.join(project.gitRepoPath, 'pnpm-lock.yaml'))) {
      pmCmd = 'pnpm remove';
    } else if (fs.existsSync(path.join(project.gitRepoPath, 'yarn.lock'))) {
      pmCmd = 'yarn remove';
    }
    const fullCmd = `${pmCmd} '${packageName}'`;

    const pm = ProcessManager.getInstance();
    pm.runScript(idx, project.gitRepoPath, 'dependency-install', fullCmd);
    res.json({ message: 'Uninstallation started' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 16. Git Commit Rollback & Revert API
app.post('/api/projects/:id/git/revert', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { hash } = req.body;
    if (!hash) return res.status(400).json({ error: 'Commit hash is required' });
    await gitService.revertCommit(hash);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/reset', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { hash, mode } = req.body;
    if (!hash || !mode) return res.status(400).json({ error: 'Commit hash and mode are required' });
    await gitService.resetToCommit(hash, mode);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 17. Docker Cockpit API
app.get('/api/docker/containers', async (req, res) => {
  try {
    const { exec } = await import('child_process');
    exec('docker ps -a --format "{{json .}}"', (err, stdout, stderr) => {
      if (err) {
        return res.json({ error: 'Docker not running or not installed', containers: [] });
      }
      const lines = stdout.trim().split('\n').filter(Boolean);
      const containers = lines.map(line => {
        try {
          const parsed = JSON.parse(line);
          return {
            id: parsed.ID,
            name: parsed.Names,
            image: parsed.Image,
            status: parsed.State || parsed.Status,
            ports: parsed.Ports
          };
        } catch {
          return null;
        }
      }).filter(Boolean);
      res.json({ containers });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/docker/containers/:id/action', async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    if (!['start', 'stop', 'restart'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action' });
    }
    if (!/^[a-f0-9]{12,64}$/i.test(id)) return res.status(400).json({error:'Invalid container ID'});
    const { execFile } = await import('child_process');
    execFile('docker', [action, id], (err, stdout, stderr) => {
      if (err) {
        return res.status(500).json({ error: stderr || err.message });
      }
      res.json({ success: true });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/docker/containers/:id/logs', async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[a-f0-9]{12,64}$/i.test(id)) return res.status(400).json({error:'Invalid container ID'});
    const { execFile } = await import('child_process');
    execFile('docker', ['logs','--tail','200', id], {timeout:10000}, (err, stdout, stderr) => {
      if (err) return res.status(500).json({error:'Could not read container logs'});
      res.json({ logs: (stdout + stderr).split('\n') });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 18. Git Stash API
app.get('/api/projects/:id/git/stash', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const stashes = await gitService.getStashes();
    res.json({ stashes });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/stash/push', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { message } = req.body;
    await gitService.pushStash(message || 'Stashed by Mission Control');
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/stash/pop', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { index } = req.body;
    await gitService.popStash(index !== undefined ? parseInt(index, 10) : 0);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/stash/drop', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { index } = req.body;
    if (index === undefined) return res.status(400).json({ error: 'Stash index is required' });
    await gitService.dropStash(parseInt(index, 10));
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 19. Git Tags API
app.get('/api/projects/:id/git/tags', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const tags = await gitService.getTags();
    res.json({ tags });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/tags/create', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { name, message } = req.body;
    if (!name || !message) return res.status(400).json({ error: 'Tag name and message are required' });
    await gitService.createTag(name, message);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/tags/push', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Tag name is required' });
    await gitService.pushTag(name);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 20. Webhook Manual Trigger API
app.post('/api/projects/:id/webhooks/trigger', async (req, res) => {
  try {
    const { url, payload } = req.body;
    if (!url) return res.status(400).json({ error: 'Webhook target URL is required' });

    const startTime = Date.now();
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify(payload === undefined ? {} : payload)
      });
      const latencyMs = Date.now() - startTime;
      const text = await response.text();
      let body: any = text;
      try {
        body = JSON.parse(text);
      } catch {
        // keep as text
      }

      const headers: Record<string, string> = {};
      response.headers.forEach((val, key) => {
        headers[key] = val;
      });

      res.json({
        status: response.status,
        statusText: response.statusText,
        headers,
        body,
        latencyMs
      });
    } catch (fetchErr: any) {
      const latencyMs = Date.now() - startTime;
      res.json({
        status: 0,
        statusText: 'Fetch Error',
        headers: {},
        body: fetchErr.message || 'Request failed',
        latencyMs
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 21. Git Submodules API
app.get('/api/projects/:id/git/submodules', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    const submodules = await gitService.getSubmodules();
    res.json({ submodules });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/submodules/update', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    await gitService.updateSubmodules();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/submodules/sync', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const gitService = new GitService(project.gitRepoPath);
    await gitService.syncSubmodules();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 22. Unified Logs API
app.get('/api/projects/:id/scripts/all/logs', (req, res) => {
  try {
    const idx = parseInt(req.params.id, 10);
    const pm = ProcessManager.getInstance();
    const logs = pm.getAllLogs(idx);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 23. Webhook Listener Wildcard & Control API
app.all('/api/webhooks/listener*', (req, res) => {
  try {
    const { method, headers, query, body, path } = req;
    webhookListenerManager.add({
      method,
      path,
      headers: headers as Record<string, any>,
      query: query as Record<string, any>,
      body
    });
    res.status(200).json({ received: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/webhooks/received', (req, res) => {
  res.json({ webhooks: webhookListenerManager.get() });
});

app.post('/api/projects/:id/webhooks/clear', (req, res) => {
  webhookListenerManager.clear();
  res.json({ success: true });
});

// 24. DB Schema ERD Details API
app.get('/api/projects/:id/db/schema/:env', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const envConfig = project.environments[req.params.env];
    if (!envConfig) {
      return res.status(404).json({ error: `Environment ${req.params.env} not found` });
    }
    const driver = createDriver(envConfig.db);
    const connected = await driver.connect(envConfig.db.connectionString);
    if (!connected) {
      return res.status(500).json({ error: 'Failed to connect to database' });
    }
    try {
      const summary = await driver.getSchemaSummary();
      res.json({ tables: summary.tables });
    } finally {
      await driver.disconnect();
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 25. Active Environment Security Leak Scanner
app.get('/api/projects/:id/env/scanner', async (req, res) => {
  try {
    const project = getProject(req.params.id);
    const repoPath = project.gitRepoPath;
    
    // Check gitignore
    const gitignorePath = path.join(repoPath, '.gitignore');
    let gitignoreExists = fs.existsSync(gitignorePath);
    let gitIgnored = false;
    if (gitignoreExists) {
      const gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');
      gitIgnored = gitignoreContent.split('\n').some(line => {
        const clean = line.trim();
        return clean === '.env' || clean.startsWith('.env*') || clean === '.env.local' || clean.includes('.env');
      });
    }

    const envFiles = await listEnvFiles(repoPath);
    const alerts: Array<{ file: string; type: 'critical' | 'warning'; message: string; key?: string }> = [];
    let score = 100;

    if (!gitIgnored) {
      alerts.push({
        file: '.gitignore',
        type: 'critical',
        message: 'No `.env` files are ignored in .gitignore! This could lead to committing sensitive credentials to your git repository.'
      });
      score -= 35;
    }

    const weakPasswords = ['admin', 'root', 'password', '123456', '12345678', 'qwerty', 'postgres', 'mysql', ''];

    for (const f of envFiles) {
      const fullPath = path.join(repoPath, f);
      if (!fs.existsSync(fullPath)) continue;
      const vars = await readEnvVariables(fullPath);
      
      for (const [key, val] of Object.entries(vars)) {
        const valUpper = val.toUpperCase();
        const keyUpper = key.toUpperCase();

        // Check for placeholder secrets
        if (valUpper.includes('TODO') || valUpper.includes('PLACEHOLDER') || valUpper.includes('YOUR_') || valUpper.includes('INSERT_') || val === 'xxxxxx') {
          alerts.push({
            file: f,
            type: 'warning',
            key,
            message: `Key "${key}" contains a placeholder value ("${val}"). Please configure a valid secret.`
          });
          score -= 5;
        }

        // Check for weak passwords
        if (keyUpper.includes('PASS') || keyUpper.includes('PWD')) {
          if (weakPasswords.includes(val.toLowerCase())) {
            alerts.push({
              file: f,
              type: 'critical',
              key,
              message: `Key "${key}" has a weak or empty password ("${val}"). Crucial security risk in production environments.`
            });
            score -= 15;
          }
        }

        // Check for HTTP URLs where HTTPS should be used
        if (keyUpper.includes('URL') || keyUpper.includes('API') || keyUpper.includes('HOST')) {
          if (val.startsWith('http://') && !val.includes('localhost') && !val.includes('127.0.0.1')) {
            alerts.push({
              file: f,
              type: 'warning',
              key,
              message: `Key "${key}" uses non-secure HTTP protocol ("${val}"). Consider enforcing HTTPS.`
            });
            score -= 8;
          }
        }
      }
    }

    // Determine Grade
    let grade = 'A+';
    if (score < 50) grade = 'F';
    else if (score < 65) grade = 'D';
    else if (score < 80) grade = 'C';
    else if (score < 90) grade = 'B';
    else if (score < 97) grade = 'A';

    res.json({
      score: Math.max(0, score),
      grade,
      gitIgnored,
      gitignoreExists,
      alerts
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(port, () => {
  console.log(`Mission Control backend running on http://localhost:${port}`);
});

