import * as fs from 'fs';
import * as path from 'path';

export interface EnvLine {
  type: 'comment' | 'empty' | 'pair';
  key?: string;
  value?: string;
  raw: string;
}

export interface EnvFileSummary {
  fileName: string;
  filePath: string;
  variables: Record<string, string>;
}

/**
 * Finds all .env* files in a given directory path.
 */
export function listEnvFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  
  try {
    const files = fs.readdirSync(dirPath);
    return files
      .filter(file => file.startsWith('.env') && fs.lstatSync(path.join(dirPath, file)).isFile())
      .map(file => path.join(dirPath, file));
  } catch (err) {
    console.error(`Failed to list env files in ${dirPath}:`, err);
    return [];
  }
}

/**
 * Parses the raw content of a .env file into structural EnvLines.
 */
export function parseEnvContent(content: string): EnvLine[] {
  const lines = content.split(/\r?\n/);
  return lines.map(line => {
    const trimmed = line.trim();
    if (!trimmed) {
      return { type: 'empty', raw: line };
    }
    if (trimmed.startsWith('#')) {
      return { type: 'comment', raw: line };
    }
    
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = match[2] || '';
      
      // Clean quotes if value is wrapped in single or double quotes
      if (value.startsWith('"') && value.endsWith('"')) {
        value = value.slice(1, -1);
      } else if (value.startsWith("'") && value.endsWith("'")) {
        value = value.slice(1, -1);
      }
      
      return { type: 'pair', key, value, raw: line };
    }
    
    return { type: 'pair', key: trimmed, value: '', raw: line };
  });
}

/**
 * Saves/updates variables in a .env file, preserving original comments and formatting where possible.
 */
export function saveEnvVariables(filePath: string, variables: Record<string, string>): void {
  let lines: EnvLine[] = [];
  let newline = '\n';
  
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf-8');
    if (content.includes('\r\n')) newline = '\r\n';
    lines = parseEnvContent(content);
  }
  
  const updatedKeys = new Set(Object.keys(variables));
  const newLines: string[] = [];
  
  // 1. Process existing lines, updating values for existing keys
  for (const line of lines) {
    if (line.type === 'pair' && line.key) {
      if (updatedKeys.has(line.key)) {
        const newValue = variables[line.key];
        // Retain format if possible, or standard key=value
        const quote = line.raw.match(/=\s*(['"])/)?.[1];
        const formatted = quote && !newValue.includes(quote) ? quote + newValue + quote : newValue;
        newLines.push(line.value === newValue ? line.raw : line.key + '=' + formatted);
        updatedKeys.delete(line.key); // Done with this key
      } else {
        // Key was deleted or not included in variables, skip it (deletes the key)
      }
    } else {
      // Keep comments and empty lines as they were
      newLines.push(line.raw);
    }
  }
  
  // 2. Append any new keys that were not present originally
  for (const key of updatedKeys) {
    newLines.push(`${key}=${variables[key]}`);
  }
  
  // 3. Write back to disk
  fs.writeFileSync(filePath, newLines.join(newline), 'utf-8');
}

/**
 * Reads a .env file and returns a simple record.
 */
export function readEnvVariables(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = parseEnvContent(content);
  const vars: Record<string, string> = {};
  
  for (const line of lines) {
    if (line.type === 'pair' && line.key) {
      vars[line.key] = line.value || '';
    }
  }
  
  return vars;
}
