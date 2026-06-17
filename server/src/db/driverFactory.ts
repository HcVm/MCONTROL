import { DatabaseDriver } from './driver';
import { PostgresDriver } from './postgres';
import { MySQLDriver } from './mysql';
import { MongoDBDriver } from './mongodb';
import { DbConfig } from '../config';

export function createDriver(dbConfig: DbConfig): DatabaseDriver {
  switch (dbConfig.type) {
    case 'postgres':
      return new PostgresDriver();
    case 'mysql':
      return new MySQLDriver();
    case 'mongodb':
      return new MongoDBDriver();
    default:
      throw new Error(`Unsupported database type: ${(dbConfig as any).type}`);
  }
}
