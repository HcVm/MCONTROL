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

  constructor(repoPath: string) {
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
        createdFiles: status.not_added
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

  async getDiff(fromBranch: string, toBranch: string): Promise<string> {
    try {
      return await this.git.diff([`${toBranch}..${fromBranch}`]);
    } catch (err) {
      console.error(`Failed to get diff between ${fromBranch} and ${toBranch}:`, err);
      return 'Diff error: branches might not be fetched or do not exist';
    }
  }
}
