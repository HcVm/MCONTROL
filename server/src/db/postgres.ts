import { Client } from 'pg';
import { DatabaseDriver, Migration } from './driver';

export class PostgresDriver implements DatabaseDriver {
  private client: Client | null = null;

  async connect(connectionString: string): Promise<boolean> {
    try {
      this.client = new Client({ connectionString });
      await this.client.connect();
      // Ensure migrations metadata table exists
      await this.client.query(`
        CREATE TABLE IF NOT EXISTS _mission_control_migrations (
          id VARCHAR(255) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          status VARCHAR(50) NOT NULL
        );
      `);
      return true;
    } catch (err) {
      console.error('Postgres connection failed:', err);
      this.client = null;
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.end();
      this.client = null;
    }
  }

  async getAppliedMigrations(): Promise<Migration[]> {
    if (!this.client) throw new Error('Not connected to PostgreSQL');
    const res = await this.client.query(
      'SELECT id, name, applied_at as "appliedAt", status FROM _mission_control_migrations ORDER BY applied_at ASC'
    );
    return res.rows.map(row => ({
      id: row.id,
      name: row.name,
      appliedAt: row.appliedAt,
      status: row.status as 'applied' | 'pending' | 'failed'
    }));
  }

  async applyMigration(migrationId: string, content: string): Promise<void> {
    if (!this.client) throw new Error('Not connected to PostgreSQL');
    
    // Execute raw migration contents within a transaction
    await this.client.query('BEGIN');
    try {
      if (content.trim()) {
        await this.client.query(content);
      }
      await this.client.query(
        'INSERT INTO _mission_control_migrations (id, name, status) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET status = $3, applied_at = CURRENT_TIMESTAMP',
        [migrationId, migrationId.split('_').slice(1).join('_') || migrationId, 'applied']
      );
      await this.client.query('COMMIT');
    } catch (err) {
      await this.client.query('ROLLBACK');
      try {
        await this.client.query(
          'INSERT INTO _mission_control_migrations (id, name, status) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET status = $3, applied_at = CURRENT_TIMESTAMP',
          [migrationId, migrationId.split('_').slice(1).join('_') || migrationId, 'failed']
        );
      } catch (logErr) {
        console.error('Failed to log failed migration:', logErr);
      }
      throw err;
    }
  }

  async getSchemaSummary(): Promise<{ tables: Array<{ name: string; rows?: number; columns?: string[] }> }> {
    if (!this.client) throw new Error('Not connected to PostgreSQL');
    
    const tableQuery = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `;
    const tablesRes = await this.client.query(tableQuery);
    
    const tables: Array<{ name: string; rows?: number; columns?: string[] }> = [];
    
    for (const row of tablesRes.rows) {
      const tableName = row.table_name;
      // Get column names
      const columnsRes = await this.client.query(
        'SELECT column_name FROM information_schema.columns WHERE table_name = $1 AND table_schema = \'public\'',
        [tableName]
      );
      const columns = columnsRes.rows.map(r => r.column_name);

      // Get count estimation or exact count (we'll do exact count for local dashboard compatibility)
      let rowCount = 0;
      try {
        const countRes = await this.client.query(`SELECT COUNT(*) as count FROM "${tableName}"`);
        rowCount = parseInt(countRes.rows[0].count, 10);
      } catch (err) {
        // Suppress errors for tables we can't select from due to permissions
      }

      tables.push({
        name: tableName,
        rows: rowCount,
        columns
      });
    }

    return { tables };
  }
}
