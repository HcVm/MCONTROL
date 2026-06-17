import { MongoClient, Db } from 'mongodb';
import { DatabaseDriver, Migration } from './driver';
import * as path from 'path';

export class MongoDBDriver implements DatabaseDriver {
  private client: MongoClient | null = null;
  private db: Db | null = null;

  async connect(connectionString: string): Promise<boolean> {
    try {
      this.client = new MongoClient(connectionString);
      await this.client.connect();
      // Extract DB name from connection string or default to "mission_control"
      const url = new URL(connectionString);
      const dbName = url.pathname.substring(1) || 'mission_control';
      this.db = this.client.db(dbName);

      // Create index on migrations collection
      await this.db.collection('_mission_control_migrations').createIndex({ id: 1 }, { unique: true });
      return true;
    } catch (err) {
      console.error('MongoDB connection failed:', err);
      this.client = null;
      this.db = null;
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
    }
  }

  async getAppliedMigrations(): Promise<Migration[]> {
    if (!this.db) throw new Error('Not connected to MongoDB');
    
    const docs = await this.db
      .collection('_mission_control_migrations')
      .find({})
      .sort({ appliedAt: 1 })
      .toArray();

    return docs.map(doc => ({
      id: doc.id,
      name: doc.name,
      appliedAt: doc.appliedAt,
      status: doc.status as 'applied' | 'pending' | 'failed'
    }));
  }

  async applyMigration(migrationId: string, content: string): Promise<void> {
    if (!this.db) throw new Error('Not connected to MongoDB');
    
    try {
      // For MongoDB, migrations are written as JS code that exports an 'up' function.
      // We evaluate the JS string or execute functions dynamically.
      // Example migration script contents:
      // module.exports = { async up(db) { ... } }
      // Or:
      // async function up(db) { ... }
      
      const scriptModule: { up?: (db: Db) => Promise<void> } = {};
      
      // Sandbox-like wrapper evaluation
      const runner = new Function('module', 'exports', 'db', 'require', `
        ${content}
        if (typeof up === 'function') {
          module.exports = { up };
        }
      `);
      
      const customModule = { exports: {} };
      runner(customModule, customModule.exports, this.db, require);
      
      const upFunction = (customModule.exports as any).up;
      if (typeof upFunction !== 'function') {
        throw new Error('Migration script does not export an "up" function');
      }

      await upFunction(this.db);

      await this.db.collection('_mission_control_migrations').updateOne(
        { id: migrationId },
        {
          $set: {
            id: migrationId,
            name: migrationId.split('_').slice(1).join('_') || migrationId,
            status: 'applied',
            appliedAt: new Date()
          }
        },
        { upsert: true }
      );
    } catch (err) {
      try {
        await this.db.collection('_mission_control_migrations').updateOne(
          { id: migrationId },
          {
            $set: {
              id: migrationId,
              name: migrationId.split('_').slice(1).join('_') || migrationId,
              status: 'failed',
              appliedAt: new Date()
            }
          },
          { upsert: true }
        );
      } catch (logErr) {
        console.error('Failed to log failed migration to MongoDB:', logErr);
      }
      throw err;
    }
  }

  async getSchemaSummary(): Promise<{ tables: Array<{ name: string; rows?: number; columns?: string[] }> }> {
    if (!this.db) throw new Error('Not connected to MongoDB');

    const collections = await this.db.listCollections().toArray();
    const tables: Array<{ name: string; rows?: number; columns?: string[] }> = [];

    for (const collInfo of collections) {
      const collName = collInfo.name;
      const count = await this.db.collection(collName).countDocuments();
      
      // Get sample document keys as column mockups for visual validation
      const sampleDoc = await this.db.collection(collName).findOne({});
      const columns = sampleDoc ? Object.keys(sampleDoc) : [];

      tables.push({
        name: collName,
        rows: count,
        columns
      });
    }

    return { tables };
  }
}
