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

  async executeQuery(sql: string): Promise<{ columns: string[]; rows: any[] }> {
    if (!this.db) throw new Error('Not connected to MongoDB');
    
    const trimmed = sql.trim();
    let collectionName = '';
    
    if (trimmed.startsWith('db.') && trimmed.includes('.find')) {
      const match = trimmed.match(/db\.([\w.-]+)\.find/);
      if (match) collectionName = match[1];
    } else if (trimmed.toLowerCase().startsWith('find ')) {
      collectionName = trimmed.substring(5).trim();
    }
    
    if (!collectionName) {
      throw new Error('For MongoDB, use query format: db.collectionName.find() or: find collectionName');
    }
    
    const docs = await this.db.collection(collectionName).find({}).limit(100).toArray();
    const keysSet = new Set<string>();
    for (const doc of docs) {
      Object.keys(doc).forEach(k => keysSet.add(k));
    }
    const columns = Array.from(keysSet);
    
    return {
      columns,
      rows: docs.map(d => ({
        ...d,
        _id: d._id ? d._id.toString() : undefined
      }))
    };
  }

  async insertRow(table: string, data: Record<string, any>): Promise<any> {
    if (!this.db) throw new Error('Not connected to MongoDB');
    const res = await this.db.collection(table).insertOne(data);
    return { ...data, _id: res.insertedId.toString() };
  }

  async updateRow(table: string, keys: Record<string, any>, data: Record<string, any>): Promise<any> {
    if (!this.db) throw new Error('Not connected to MongoDB');
    const { ObjectId } = await import('mongodb');
    const filter: Record<string, any> = {};
    for (const k of Object.keys(keys)) {
      if (k === '_id' && typeof keys[k] === 'string') {
        try {
          filter[k] = new ObjectId(keys[k]);
        } catch {
          filter[k] = keys[k];
        }
      } else {
        filter[k] = keys[k];
      }
    }
    const { _id, ...setData } = data;
    await this.db.collection(table).updateOne(filter, { $set: setData });
    return { ...keys, ...data };
  }

  async deleteRow(table: string, keys: Record<string, any>): Promise<any> {
    if (!this.db) throw new Error('Not connected to MongoDB');
    const { ObjectId } = await import('mongodb');
    const filter: Record<string, any> = {};
    for (const k of Object.keys(keys)) {
      if (k === '_id' && typeof keys[k] === 'string') {
        try {
          filter[k] = new ObjectId(keys[k]);
        } catch {
          filter[k] = keys[k];
        }
      } else {
        filter[k] = keys[k];
      }
    }
    const res = await this.db.collection(table).deleteOne(filter);
    return { affectedRows: res.deletedCount };
  }
}
