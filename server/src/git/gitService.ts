import simpleGit, { SimpleGit } from 'simple-git';

export interface BranchInfo {
  name: string;
  isCurrent: boolean;
  ahead: number;
  behind: number;
  lastCommitHash: string;
  lastCommitMessage: string;
  lastCommitAuthor: string;
  lastCommitDate: string;
}

export class GitService {
  private git: SimpleGit;
  private repoPath: string;

  constructor(repoPath: string) {
    this.repoPath = repoPath;
    this.git = simpleGit(repoPath);
  }

  async isRepo(): Promise<boolean> {
    try {
      return await this.git.checkIsRepo();
    } catch {
      return false;
    }
  }

  async getStatus() {
    try {
      const status = await this.git.status();
      return {
        currentBranch: status.current,
        isClean: status.isClean(),
        modifiedFiles: status.modified,
        createdFiles: status.not_added,
        conflictedFiles: status.conflicted
      };
    } catch (err) {
      console.error('Failed to get git status:', err);
      return null;
    }
  }

  async getBranches(targetBranch: string = 'main'): Promise<BranchInfo[]> {
    try {
      const branchSummary = await this.git.branch();
      const branches: BranchInfo[] = [];

      for (const branchName of Object.keys(branchSummary.branches)) {
        const branchObj = branchSummary.branches[branchName];
        
        let ahead = 0;
        let behind = 0;

        // Calculate ahead/behind if it's not the target branch
        if (branchObj.name !== targetBranch) {
          try {
            // Find commits only in branchName but not in targetBranch (ahead)
            const aheadCommits = await this.git.raw([
              'rev-list',
              '--count',
              `${targetBranch}..${branchObj.name}`
            ]);
            ahead = parseInt(aheadCommits.trim(), 10) || 0;

            // Find commits only in targetBranch but not in branchName (behind)
            const behindCommits = await this.git.raw([
              'rev-list',
              '--count',
              `${branchObj.name}..${targetBranch}`
            ]);
            behind = parseInt(behindCommits.trim(), 10) || 0;
          } catch (e) {
            // Target branch might not exist locally, ignore or set to 0
          }
        }

        // Get details of the last commit on this branch
        let lastCommitHash = branchObj.commit;
        let lastCommitMessage = '';
        let lastCommitAuthor = '';
        let lastCommitDate = '';

        try {
          const logRes = await this.git.log({
            from: branchObj.name,
            maxCount: 1
          });
          if (logRes.latest) {
            lastCommitMessage = logRes.latest.message;
            lastCommitAuthor = logRes.latest.author_name;
            lastCommitDate = logRes.latest.date;
          }
        } catch (err) {
          // ignore
        }

        branches.push({
          name: branchObj.name,
          isCurrent: branchObj.current,
          ahead,
          behind,
          lastCommitHash,
          lastCommitMessage,
          lastCommitAuthor,
          lastCommitDate
        });
      }

      return branches;
    } catch (err) {
      console.error('Failed to fetch branches:', err);
      return [];
    }
  }

  async checkout(branchName: string): Promise<void> {
    await this.git.checkout(branchName);
  }

  async createBranch(branchName: string, startPoint?: string): Promise<void> {
    if (startPoint) {
      await this.git.checkoutBranch(branchName, startPoint);
    } else {
      await this.git.checkoutLocalBranch(branchName);
    }
  }

  async deleteBranch(branchName: string, force?: boolean): Promise<void> {
    await this.git.deleteLocalBranch(branchName, force);
  }

  async pushBranch(branchName: string): Promise<void> {
    await this.git.push(['-u', 'origin', branchName]);
  }

  async pullBranch(): Promise<void> {
    await this.git.pull();
  }

  async commit(message: string, files?: string[]): Promise<void> {
    if (files && files.length > 0) {
      await this.git.add(files);
    } else {
      await this.git.add('.');
    }
    await this.git.commit(message);
  }

  async getLog(maxCount: number = 20) {
    try {
      const logs = await this.git.log({ maxCount });
      return logs.all.map(log => ({
        hash: log.hash,
        date: log.date,
        message: log.message,
        author_name: log.author_name,
        author_email: log.author_email
      }));
    } catch (err) {
      console.error('Failed to get git log:', err);
      return [];
    }
  }

  async fetchRemote(): Promise<void> {
    await this.git.fetch(['--all', '--prune']);
  }

  async getDiff(fromBranch: string, toBranch: string): Promise<string> {
    try {
      return await this.git.diff([`${toBranch}..${fromBranch}`]);
    } catch (err) {
      console.error(`Failed to get diff between ${fromBranch} and ${toBranch}:`, err);
      return 'Diff error: branches might not be fetched or do not exist';
    }
  }

  async getFileDiff(filePath: string): Promise<string> {
    try {
      return await this.git.diff([filePath]);
    } catch (err) {
      console.error(`Failed to get diff for file ${filePath}:`, err);
      return 'Diff error: failed to retrieve file diff';
    }
  }

  async mergeBranch(branchName: string): Promise<{ success: boolean; conflicts: string[]; message?: string }> {
    try {
      await this.git.merge([branchName]);
      return { success: true, conflicts: [] };
    } catch (err: any) {
      console.error(`Failed to merge ${branchName}:`, err);
      const conflicts = await this.getConflictedFiles();
      return {
        success: false,
        conflicts,
        message: err.message || 'Merge conflict occurred'
      };
    }
  }

  async getConflictedFiles(): Promise<string[]> {
    try {
      const status = await this.git.status();
      return status.conflicted;
    } catch (err) {
      console.error('Failed to get conflicted files:', err);
      return [];
    }
  }

  async resolveFileConflict(filePath: string, resolution: 'ours' | 'theirs' | string): Promise<void> {
    const fs = await import('fs');
    const path = await import('path');
    const absolutePath = path.join(this.repoPath, filePath);

    if (resolution === 'ours') {
      await this.git.checkout(['--ours', filePath]);
    } else if (resolution === 'theirs') {
      await this.git.checkout(['--theirs', filePath]);
    } else {
      fs.writeFileSync(absolutePath, resolution, 'utf8');
    }
    await this.git.add(filePath);
  }

  async revertCommit(hash: string): Promise<void> {
    await this.git.revert(hash);
  }

  async resetToCommit(hash: string, mode: 'soft' | 'hard'): Promise<void> {
    await this.git.reset([`--${mode}`, hash]);
  }

  async getStashes(): Promise<Array<{ index: number; description: string }>> {
    try {
      const res = await this.git.raw(['stash', 'list']);
      if (!res.trim()) return [];
      return res.trim().split('\n').map((line, idx) => {
        const match = line.match(/stash@{(\d+)}:\s*(.*)/);
        return {
          index: match ? parseInt(match[1], 10) : idx,
          description: match ? match[2] : line
        };
      });
    } catch (err) {
      console.error('Failed to get stashes:', err);
      return [];
    }
  }

  async pushStash(message: string): Promise<void> {
    await this.git.raw(['stash', 'push', '-m', message]);
  }

  async popStash(index: number = 0): Promise<void> {
    await this.git.raw(['stash', 'pop', `stash@{${index}}`]);
  }

  async dropStash(index: number): Promise<void> {
    await this.git.raw(['stash', 'drop', `stash@{${index}}`]);
  }

  async getTags(): Promise<Array<{ name: string; message: string }>> {
    try {
      const res = await this.git.raw(['tag', '-n']);
      if (!res.trim()) return [];
      return res.trim().split('\n').map(line => {
        const parts = line.trim().split(/\s+/);
        const name = parts[0];
        const message = parts.slice(1).join(' ');
        return { name, message };
      });
    } catch (err) {
      console.error('Failed to list tags:', err);
      return [];
    }
  }

  async createTag(name: string, message: string): Promise<void> {
    await this.git.raw(['tag', '-a', name, '-m', message]);
  }

  async pushTag(name: string): Promise<void> {
    await this.git.raw(['push', 'origin', name]);
  }

  async getSubmodules(): Promise<Array<{ path: string; commitHash: string; status: string }>> {
    try {
      const res = await this.git.raw(['submodule', 'status']);
      if (!res.trim()) return [];
      return res.trim().split('\n').map(line => {
        const prefix = line[0];
        const parts = line.substring(1).trim().split(/\s+/);
        const commitHash = parts[0] || '';
        const path = parts[1] || '';
        let status = 'active';
        if (prefix === '-') status = 'uninitialized';
        if (prefix === '+') status = 'modified';
        if (prefix === 'U') status = 'conflict';
        return { path, commitHash, status };
      });
    } catch (err) {
      console.error('Failed to get submodules:', err);
      return [];
    }
  }

  async updateSubmodules(): Promise<void> {
    await this.git.raw(['submodule', 'update', '--init', '--recursive']);
  }

  async syncSubmodules(): Promise<void> {
    await this.git.raw(['submodule', 'sync']);
  }
}
