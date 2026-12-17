import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

export interface ProcessStatus {
  scriptName: string;
  running: boolean;
  pid?: number;
}

export class ProcessManager {
  private static instance: ProcessManager;
  // Key format: `${projectIndex}_${scriptName}`
  private processes: Map<string, { child: ChildProcess; logs: string[] }> = new Map();

  private packageResults = new Map<number, {success:boolean; logs:string[]}>();

  public packageStatus(projectIndex:number) {
    const active = this.processes.get(projectIndex + '_dependency-install');
    if (active) return {running:true, logs:active.logs};
    const last = this.packageResults.get(projectIndex);
    return last ? {running:false, ...last} : undefined;
  }

  private constructor() {}

  public static getInstance(): ProcessManager {
    if (!ProcessManager.instance) {
      ProcessManager.instance = new ProcessManager();
    }
    return ProcessManager.instance;
  }

  /**
   * Spawns a command in the background for a project.
   */
  public runScript(projectIndex: number, projectPath: string, scriptName: string, commandStr: string): void {
    const key = `${projectIndex}_${scriptName}`;
    if (this.processes.has(key)) {
      throw new Error(`Script "${scriptName}" is already running.`);
    }

    // Split command and arguments, or use shell execution (best for cross-platform commands)
    const isWindows = process.platform === 'win32';
    const shell = isWindows ? 'powershell.exe' : '/bin/sh';
    const args = isWindows ? ['-NoProfile', '-Command', commandStr] : ['-c', commandStr];

    const child = spawn(shell, args, {
      cwd: projectPath,
      env: { ...process.env, FORCE_COLOR: '1' }
    });

    const processData = {
      child,
      logs: [`[Mission Control] Starting script: ${commandStr}\n`]
    };

    if (scriptName === 'dependency-install') this.packageResults.delete(projectIndex);
    this.processes.set(key, processData);

    const finish = (success:boolean) => {
      if (this.processes.get(key) !== processData) return;
      if (scriptName === 'dependency-install') {
        this.packageResults.set(projectIndex,{success,logs:processData.logs.slice(-100)});
      }
      this.processes.delete(key);
    };

    const appendLog = (data: Buffer) => {
      const text = data.toString('utf-8');
      const lines = text.split(/\r?\n/);
      
      // Push each line, keeping max 500 lines in history
      processData.logs.push(...lines);
      if (processData.logs.length > 500) {
        processData.logs = processData.logs.slice(processData.logs.length - 500);
      }
    };

    child.stdout?.on('data', appendLog);
    child.stderr?.on('data', appendLog);

    child.on('close', (code) => {
      processData.logs.push(`\n[Mission Control] Process exited with code ${code}\n`);
      finish(code === 0);
    });

    child.on('error', (err) => {
      processData.logs.push(`\n[Mission Control] Spawn error: ${err.message}\n`);
      finish(false);
    });
  }

  /**
   * Stops a running background process.
   */
  public stopScript(projectIndex: number, scriptName: string): void {
    const key = `${projectIndex}_${scriptName}`;
    const proc = this.processes.get(key);
    if (!proc) {
      throw new Error(`Script "${scriptName}" is not running.`);
    }

    try {
      if (process.platform === 'win32') {
        // Under Windows, simple child.kill() may not terminate child processes of the shell
        // Using taskkill is much more reliable
        if (proc.child.pid) {
          spawn('taskkill', ['/pid', proc.child.pid.toString(), '/f', '/t']);
        }
      } else {
        proc.child.kill('SIGTERM');
      }
      proc.logs.push('\n[Mission Control] Stop command sent.\n');
    } catch (err: any) {
      console.error(`Failed to terminate script ${scriptName}:`, err);
    }
    if (scriptName === 'dependency-install') this.packageResults.set(projectIndex,{success:false,logs:proc.logs.slice(-100)});
    this.processes.delete(key);
  }

  /**
   * Retrieves log lines for a script.
   */
  public getLogs(projectIndex: number, scriptName: string): string[] {
    const key = `${projectIndex}_${scriptName}`;
    const proc = this.processes.get(key);
    return proc ? proc.logs : ['[Mission Control] Process is not running and has no active logs.\n'];
  }

  /**
   * Retrieves status for all potential scripts.
   */
  public getStatus(projectIndex: number, availableScripts: string[]): ProcessStatus[] {
    return availableScripts.map(scriptName => {
      const key = `${projectIndex}_${scriptName}`;
      const proc = this.processes.get(key);
      return {
        scriptName,
        running: !!proc,
        pid: proc?.child.pid
      };
    });
  }

  public getAllLogs(projectIndex: number): Array<{ scriptName: string; text: string }> {
    const allLogs: Array<{ scriptName: string; text: string }> = [];
    for (const [key, value] of this.processes.entries()) {
      if (key.startsWith(`${projectIndex}_`)) {
        const scriptName = key.substring(`${projectIndex}_`.length);
        value.logs.forEach(logLine => {
          allLogs.push({ scriptName, text: logLine });
        });
      }
    }
    return allLogs;
  }

  public getActiveProcesses(): Array<{ key: string; projectIndex: number; scriptName: string; pid?: number }> {
    const list: Array<{ key: string; projectIndex: number; scriptName: string; pid?: number }> = [];
    for (const [key, value] of this.processes.entries()) {
      const parts = key.split('_');
      const projectIndex = parseInt(parts[0], 10);
      const scriptName = parts.slice(1).join('_');
      list.push({
        key,
        projectIndex,
        scriptName,
        pid: value.child.pid
      });
    }
    return list;
  }
}
