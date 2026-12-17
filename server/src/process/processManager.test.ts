import { spawn } from 'child_process';
import { EventEmitter } from 'events';
import { ProcessManager } from './processManager';

jest.mock('child_process', () => ({ spawn: jest.fn() }));

describe('Package operation status', () => {
  it.each([0, 1])('keeps the last result after exit code %i', code => {
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter() });
    (spawn as jest.Mock).mockReturnValueOnce(child);
    const pm = ProcessManager.getInstance();
    pm.runScript(42, '.', 'dependency-install', 'test');
    expect(pm.packageStatus(42)?.running).toBe(true);
    child.stdout.emit('data', Buffer.from('package output'));
    child.emit('close', code);
    expect(pm.packageStatus(42)).toMatchObject({
      running: false,
      success: code === 0,
      logs: expect.arrayContaining(['package output'])
    });
    expect(pm.packageStatus(43)).toBeUndefined();
  });
});
