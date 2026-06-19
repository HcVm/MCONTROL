export interface RemoteBranchMetadata {
  branchName: string;
  prNumber?: number;
  prUrl?: string;
  prStatus?: 'open' | 'merged' | 'closed';
  ciStatus?: 'success' | 'failed' | 'running' | 'none';
}

export interface PullRequestInfo {
  number: number;
  title: string;
  url: string;
  sourceBranch: string;
  targetBranch: string;
  authorName: string;
  authorAvatar?: string;
  createdAt: string;
  ciStatus: 'success' | 'failed' | 'running' | 'none';
}

export class GitProviderClient {
  private provider: 'github' | 'gitlab' | 'none';
  private owner: string;
  private repo: string;
  private token?: string;

  constructor(provider: 'github' | 'gitlab' | 'none' = 'none', owner: string = '', repo: string = '', token?: string) {
    this.provider = provider;
    this.owner = owner;
    this.repo = repo;
    this.token = token;
  }

  async getEnrichedMetadata(branchNames: string[]): Promise<Record<string, RemoteBranchMetadata>> {
    const results: Record<string, RemoteBranchMetadata> = {};
    
    // Default metadata values
    for (const bName of branchNames) {
      results[bName] = { branchName: bName, ciStatus: 'none' };
    }

    if (this.provider === 'none' || !this.owner || !this.repo) {
      return results;
    }

    try {
      if (this.provider === 'github') {
        await this.enrichGitHub(results);
      } else if (this.provider === 'gitlab') {
        await this.enrichGitLab(results);
      }
    } catch (err) {
      console.error(`Error enriching Git provider metadata (${this.provider}):`, err);
    }

    return results;
  }

  async getOpenPullRequests(): Promise<PullRequestInfo[]> {
    if (this.provider === 'none' || !this.owner || !this.repo) {
      return [];
    }

    const prList: PullRequestInfo[] = [];

    try {
      if (this.provider === 'github') {
        const headers: Record<string, string> = {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'Mission-Control-App'
        };
        if (this.token) {
          headers['Authorization'] = `token ${this.token}`;
        }

        const res = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}/pulls?state=open&per_page=50`, { headers });
        if (res.ok) {
          const pulls: any[] = await res.json();
          for (const pr of pulls) {
            prList.push({
              number: pr.number,
              title: pr.title,
              url: pr.html_url,
              sourceBranch: pr.head.ref,
              targetBranch: pr.base.ref,
              authorName: pr.user.login,
              authorAvatar: pr.user.avatar_url,
              createdAt: pr.created_at,
              ciStatus: 'none' // default
            });
          }
        }
      } else if (this.provider === 'gitlab') {
        const headers: Record<string, string> = {};
        if (this.token) {
          headers['PRIVATE-TOKEN'] = this.token;
        }

        const encodedPath = encodeURIComponent(`${this.owner}/${this.repo}`);
        const res = await fetch(`https://gitlab.com/api/v4/projects/${encodedPath}/merge_requests?state=opened&per_page=50`, { headers });
        if (res.ok) {
          const mrs: any[] = await res.json();
          for (const mr of mrs) {
            prList.push({
              number: mr.iid,
              title: mr.title,
              url: mr.web_url,
              sourceBranch: mr.source_branch,
              targetBranch: mr.target_branch,
              authorName: mr.author.username,
              authorAvatar: mr.author.avatar_url,
              createdAt: mr.created_at,
              ciStatus: 'none'
            });
          }
        }
      }
    } catch (err) {
      console.error('Failed to retrieve Pull Requests from Git API:', err);
    }

    return prList;
  }

  private async enrichGitHub(results: Record<string, RemoteBranchMetadata>) {
    const headers: Record<string, string> = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Mission-Control-App'
    };
    if (this.token) {
      headers['Authorization'] = `token ${this.token}`;
    }

    // 1. Fetch Pull Requests
    const pullsUrl = `https://api.github.com/repos/${this.owner}/${this.repo}/pulls?state=open&per_page=100`;
    try {
      const res = await fetch(pullsUrl, { headers });
      if (res.ok) {
        const pulls: any[] = await res.json();
        for (const pr of pulls) {
          const branchName = pr.head.ref;
          if (results[branchName]) {
            results[branchName].prNumber = pr.number;
            results[branchName].prUrl = pr.html_url;
            results[branchName].prStatus = 'open';
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch GitHub PRs:', err);
    }

    // 2. Fetch CI Status for each branch head
    for (const [branchName, meta] of Object.entries(results)) {
      const statusUrl = `https://api.github.com/repos/${this.owner}/${this.repo}/commits/${branchName}/status`;
      try {
        const res = await fetch(statusUrl, { headers });
        if (res.ok) {
          const statusData = await res.json();
          const state = statusData.state; // 'success', 'failure', 'pending', etc.
          if (state === 'success') {
            meta.ciStatus = 'success';
          } else if (state === 'failure' || state === 'error') {
            meta.ciStatus = 'failed';
          } else if (state === 'pending') {
            meta.ciStatus = 'running';
          }
        }
      } catch (err) {
        // suppress
      }
    }
  }

  private async enrichGitLab(results: Record<string, RemoteBranchMetadata>) {
    const headers: Record<string, string> = {};
    if (this.token) {
      headers['PRIVATE-TOKEN'] = this.token;
    }

    const encodedPath = encodeURIComponent(`${this.owner}/${this.repo}`);
    
    // 1. Fetch Merge Requests
    const mrUrl = `https://gitlab.com/api/v4/projects/${encodedPath}/merge_requests?state=opened&per_page=100`;
    try {
      const res = await fetch(mrUrl, { headers });
      if (res.ok) {
        const mrs: any[] = await res.json();
        for (const mr of mrs) {
          const branchName = mr.source_branch;
          if (results[branchName]) {
            results[branchName].prNumber = mr.iid;
            results[branchName].prUrl = mr.web_url;
            results[branchName].prStatus = 'open';
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch GitLab MRs:', err);
    }

    // 2. Fetch Pipelines
    for (const [branchName, meta] of Object.entries(results)) {
      const pipelinesUrl = `https://gitlab.com/api/v4/projects/${encodedPath}/pipelines?ref=${branchName}&per_page=1`;
      try {
        const res = await fetch(pipelinesUrl, { headers });
        if (res.ok) {
          const pipelines: any[] = await res.json();
          if (pipelines.length > 0) {
            const status = pipelines[0].status; // 'success', 'failed', 'running', 'pending'
            if (status === 'success') meta.ciStatus = 'success';
            else if (status === 'failed') meta.ciStatus = 'failed';
            else if (status === 'running' || status === 'pending') meta.ciStatus = 'running';
          }
        }
      } catch (err) {
        // suppress
      }
    }
  }
}
