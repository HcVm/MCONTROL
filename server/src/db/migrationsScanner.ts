import * as fs from 'fs';
import * as path from 'path';

export interface LocalMigration {
  id: string; // e.g. '20260617001_init'
  name: string;
  fileName: string;
  filePath: string;
  type: 'sql' | 'mongodb';
}

export function scanMigrationsDirectory(migrationsPath: string): LocalMigration[] {
  try {
    if (!fs.existsSync(migrationsPath)) {
      // Create it if it doesn't exist
      fs.mkdirSync(migrationsPath, { recursive: true });
    }

    const files = fs.readdirSync(migrationsPath);
    const migrations: LocalMigration[] = [];

    for (const file of files) {
      const filePath = path.join(migrationsPath, file);
      const stat = fs.statSync(filePath);

      if (stat.isFile()) {
        const ext = path.extname(file).toLowerCase();
        
        if (ext === '.sql') {
          // SQL Migration
          const id = path.basename(file, ext);
          const name = id.split('_').slice(1).join('_') || id;
          migrations.push({
            id,
            name,
            fileName: file,
            filePath,
            type: 'sql'
          });
        } else if (ext === '.js' || ext === '.ts') {
          // MongoDB JS/TS Migration
          const id = path.basename(file, ext);
          const name = id.split('_').slice(1).join('_') || id;
          migrations.push({
            id,
            name,
            fileName: file,
            filePath,
            type: 'mongodb'
          });
        }
      }
    }

    // Sort by ID to ensure sequential order (common pattern for migrations)
    return migrations.sort((a, b) => a.id.localeCompare(b.id));
  } catch (err) {
    console.error('Error scanning migrations directory:', err);
    return [];
  }
}

export function readMigrationContent(filePath: string): string {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    console.error(`Failed to read migration file ${filePath}:`, err);
    return '';
  }
}
