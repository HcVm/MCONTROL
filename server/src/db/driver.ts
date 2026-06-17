export interface Migration {
  id: string; // unique identifier, e.g. "20260617001_init"
  name: string;
  appliedAt?: Date;
  status: 'applied' | 'pending' | 'failed';
}

export interface DatabaseDriver {
  connect(connectionString: string): Promise<boolean>;
  disconnect(): Promise<void>;
  getAppliedMigrations(): Promise<Migration[]>;
  applyMigration(migrationId: string, content: string): Promise<void>;
  getSchemaSummary(): Promise<{ tables: Array<{ name: string; rows?: number; columns?: string[] }> }>;
}
