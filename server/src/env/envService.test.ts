import * as fs from 'fs';
import * as path from 'path';
import { parseEnvContent, readEnvVariables, saveEnvVariables, listEnvFiles } from './envService';

const TEST_DIR = path.join(__dirname, '..', '..', 'temp_test_dir');

describe('envService', () => {
  beforeAll(() => {
    if (!fs.existsSync(TEST_DIR)) {
      fs.mkdirSync(TEST_DIR);
    }
  });

  afterAll(() => {
    if (fs.existsSync(TEST_DIR)) {
      const files = fs.readdirSync(TEST_DIR);
      for (const file of files) {
        fs.unlinkSync(path.join(TEST_DIR, file));
      }
      fs.rmdirSync(TEST_DIR);
    }
  });

  describe('parseEnvContent', () => {
    it('should parse variables, comments, and empty lines correctly', () => {
      const content = `
# This is a comment
DB_PORT=5432
DB_HOST="localhost"
API_KEY='secret_value'
INVALID_LINE
`;
      const parsed = parseEnvContent(content);
      expect(parsed).toHaveLength(7);
      
      expect(parsed[0].type).toBe('empty');
      
      expect(parsed[1].type).toBe('comment');
      expect(parsed[1].raw).toBe('# This is a comment');
      
      expect(parsed[2]).toEqual({
        type: 'pair',
        key: 'DB_PORT',
        value: '5432',
        raw: 'DB_PORT=5432'
      });
      
      expect(parsed[3]).toEqual({
        type: 'pair',
        key: 'DB_HOST',
        value: 'localhost',
        raw: 'DB_HOST="localhost"'
      });
      
      expect(parsed[4]).toEqual({
        type: 'pair',
        key: 'API_KEY',
        value: 'secret_value',
        raw: "API_KEY='secret_value'"
      });
    });
  });

  describe('listEnvFiles', () => {
    it('should find all .env* files in the directory', () => {
      fs.writeFileSync(path.join(TEST_DIR, '.env'), 'A=1');
      fs.writeFileSync(path.join(TEST_DIR, '.env.local'), 'B=2');
      fs.writeFileSync(path.join(TEST_DIR, 'not-an-env-file'), 'C=3');
      
      const files = listEnvFiles(TEST_DIR);
      expect(files).toHaveLength(2);
      expect(files.map(f => path.basename(f))).toContain('.env');
      expect(files.map(f => path.basename(f))).toContain('.env.local');
    });
  });

  describe('readEnvVariables', () => {
    it('should read variable values into a dictionary', () => {
      const filePath = path.join(TEST_DIR, '.env.read_test');
      fs.writeFileSync(filePath, 'PORT=3000\nHOST=localhost\n# COMMENT\n');
      
      const vars = readEnvVariables(filePath);
      expect(vars).toEqual({
        PORT: '3000',
        HOST: 'localhost'
      });
    });
  });

  describe('saveEnvVariables', () => {
    it('preserves quoted values and Windows line endings when editing another key', () => {
      const file = path.join(TEST_DIR, '.env.quoted');
      fs.writeFileSync(file, 'NAME = "Store #1"\r\nMODE="dev"\r\n');
      saveEnvVariables(file, { NAME: 'Store #1', MODE: 'test' });
      expect(fs.readFileSync(file, 'utf8')).toBe('NAME = "Store #1"\r\nMODE="test"\r\n');
    });

    it('should write variables, append new ones, and preserve comments', () => {
      const filePath = path.join(TEST_DIR, '.env.write_test');
      const initialContent = `# Init Config
PORT=3000
# Keep me
DB_HOST=127.0.0.1
`;
      fs.writeFileSync(filePath, initialContent);
      
      // Update DB_HOST, delete PORT, add API_URL
      const newVars = {
        DB_HOST: 'database.internal',
        API_URL: 'http://localhost:4000'
      };
      
      saveEnvVariables(filePath, newVars);
      
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n');
      
      // Verify structure is preserved
      expect(lines).toContain('# Init Config');
      expect(lines).toContain('# Keep me');
      expect(lines).toContain('DB_HOST=database.internal');
      expect(lines).toContain('API_URL=http://localhost:4000');
      // PORT should have been removed since it is not in newVars
      expect(content).not.toContain('PORT=3000');
    });
  });
});
