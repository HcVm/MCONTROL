import mysql from 'mysql2/promise';
import { DatabaseDriver, Migration } from './driver';

export class MySQLDriver implements DatabaseDriver {
  private connection: mysql.Connection | null = null;

  async connect(connectionString: string): Promise<boolean> {
    try {
      this.connection = await mysql.createConnection(connectionString);
      // Ensure migrations metadata table exists
      await this.connection.query(`
        CREATE TABLE IF NOT EXISTS _mission_control_migrations (
          id VARCHAR(255) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          status VARCHAR(50) NOT NULL
        );
      `);
      return true;
    } catch (err) {
      console.error('MySQL connection failed:', err);
      this.connection = null;
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.end();
      this.connection = null;
    }
  }

  async getAppliedMigrations(): Promise<Migration[]> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    const [rows]: any = await this.connection.query(
      'SELECT id, name, applied_at as appliedAt, status FROM _mission_control_migrations ORDER BY applied_at ASC'
    );
    return rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      appliedAt: row.appliedAt ? new Date(row.appliedAt) : undefined,
      status: row.status as 'applied' | 'pending' | 'failed'
    }));
  }

  async applyMigration(migrationId: string, content: string): Promise<void> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    
    await this.connection.beginTransaction();
    try {
      if (content.trim()) {
        // mysql2 executes multi-statement queries only if multipleStatements is enabled. 
        // We will run split queries or execute raw sql
        // Clean and run statements or raw text
        await this.connection.query(content);
      }
      await this.connection.query(
        'INSERT INTO _mission_control_migrations (id, name, status) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE status = ?, applied_at = CURRENT_TIMESTAMP',
        [migrationId, migrationId.split('_').slice(1).join('_') || migrationId, 'applied', 'applied']
      );
      await this.connection.commit();
    } catch (err) {
      await this.connection.rollback();
      try {
        await this.connection.query(
          'INSERT INTO _mission_control_migrations (id, name, status) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE status = ?, applied_at = CURRENT_TIMESTAMP',
          [migrationId, migrationId.split('_').slice(1).join('_') || migrationId, 'failed', 'failed']
        );
      } catch (logErr) {
        console.error('Failed to log failed migration:', logErr);
      }
      throw err;
    }
  }

  async getSchemaSummary(): Promise<{ tables: Array<{ name: string; rows?: number; columns?: string[] }> }> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    
    // Get table names
    const [tableRows]: any = await this.connection.query('SHOW TABLES');
    const tables: Array<{ name: string; rows?: number; columns?: string[] }> = [];

    for (const row of tableRows) {
      const tableName = Object.values(row)[0] as string;
      
      // Get columns
      const [colRows]: any = await this.connection.query(`SHOW COLUMNS FROM \`${tableName}\``);
      const columns = colRows.map((c: any) => c.Field);

      // Get count
      let rowCount = 0;
      try {
        const [countRows]: any = await this.connection.query(`SELECT COUNT(*) as count FROM \`${tableName}\``);
        rowCount = countRows[0].count;
      } catch (err) {
        // suppress
      }

      tables.push({
        name: tableName,
        rows: rowCount,
        columns
      });
    }

    return { tables };
  }

  async executeQuery(sql: string): Promise<{ columns: string[]; rows: any[] }> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    
    const trimmed = sql.trim().toLowerCase();
    if (!trimmed.startsWith('select') && !trimmed.startsWith('show') && !trimmed.startsWith('explain')) {
      throw new Error('Only SELECT, SHOW, and EXPLAIN queries are allowed in DB Explorer for security reasons.');
    }

    const [rows, fields]: any = await this.connection.query(sql);
    const columns = fields ? fields.map((f: any) => f.name) : [];
    return {
      columns,
      rows: Array.isArray(rows) ? rows : []
    };
  }

  async insertRow(table: string, data: Record<string, any>): Promise<any> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map(() => '?').join(', ');
    const cols = keys.map(k => `\`${k}\``).join(', ');
    const sql = `INSERT INTO \`${table}\` (${cols}) VALUES (${placeholders})`;
    const [result]: any = await this.connection.query(sql, values);
    if (result.insertId) {
      return { ...data, id: result.insertId };
    }
    return data;
  }

  async updateRow(table: string, keys: Record<string, any>, data: Record<string, any>): Promise<any> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    const updateKeys = Object.keys(data);
    const updateValues = Object.values(data);
    const whereKeys = Object.keys(keys);
    const whereValues = Object.values(keys);

    const setClauses = updateKeys.map(k => `\`${k}\` = ?`).join(', ');
    const whereClauses = whereKeys.map(k => `\`${k}\` = ?`).join(' AND ');

    const sql = `UPDATE \`${table}\` SET ${setClauses} WHERE ${whereClauses}`;
    await this.connection.query(sql, [...updateValues, ...whereValues]);
    return { ...keys, ...data };
  }

  async deleteRow(table: string, keys: Record<string, any>): Promise<any> {
    if (!this.connection) throw new Error('Not connected to MySQL');
    const whereKeys = Object.keys(keys);
    const whereValues = Object.values(keys);
    const whereClauses = whereKeys.map(k => `\`${k}\` = ?`).join(' AND ');

    const sql = `DELETE FROM \`${table}\` WHERE ${whereClauses}`;
    const [result]: any = await this.connection.query(sql, whereValues);
    return { affectedRows: result.affectedRows };
  }
}
