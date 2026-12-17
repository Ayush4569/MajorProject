import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

export interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  publicRepos: number;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  htmlUrl: string;
  description: string;
  defaultBranch: string;
  updatedAt: string;
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
}

async function parseGitHubError(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (body?.message) return `${res.status} ${body.message}`;
  } catch {
    // ignore JSON parse error
  }
  return `${res.status} ${res.statusText || fallback}`.trim();
}

export async function validateGitHubToken(token: string): Promise<GitHubUser> {
  const cleanToken = token.trim();
  const res = await fetch('https://api.github.com/user', {
    headers: {
      'Authorization': `Bearer ${cleanToken}`,
      'User-Agent': 'API-Impact-Analyzer-App',
      'Accept': 'application/vnd.github.v3+json'
    }
  });

  if (!res.ok) {
    const detail = await parseGitHubError(res, 'Unauthorized');
    throw new Error(`GitHub token verification failed: ${detail}`);
  }

  const data = await res.json();
  return {
    login: data.login,
    name: data.name || data.login,
    avatarUrl: data.avatar_url,
    publicRepos: data.public_repos
  };
}

export async function getUserRepositories(token: string): Promise<GitHubRepo[]> {
  const res = await fetch('https://api.github.com/user/repos?sort=updated&per_page=100', {
    headers: {
      'Authorization': `Bearer ${token}`,
      'User-Agent': 'API-Impact-Analyzer-App',
      'Accept': 'application/vnd.github.v3+json'
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch GitHub repositories: ${res.statusText}`);
  }

  const repos = await res.json();
  return repos.map((r: any) => ({
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    owner: r.owner.login,
    private: r.private,
    htmlUrl: r.html_url,
    description: r.description || '',
    defaultBranch: r.default_branch || 'main',
    updatedAt: r.updated_at
  }));
}

export async function getRepositoryBranches(token: string, owner: string, repo: string): Promise<GitHubBranch[]> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/branches`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'User-Agent': 'API-Impact-Analyzer-App',
      'Accept': 'application/vnd.github.v3+json'
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch branches for ${owner}/${repo}: ${res.statusText}`);
  }

  const branches = await res.json();
  return branches.map((b: any) => ({
    name: b.name,
    protected: b.protected || false
  }));
}

export async function fetchGitHubRepoWorkspace(
  token: string,
  owner: string,
  repo: string,
  branch: string
): Promise<string> {
  const targetDir = path.resolve(process.cwd(), '.tmp/github_repos', `${owner}_${repo}_${branch}`);
  const zipPath = `${targetDir}.zip`;

  fs.mkdirSync(path.dirname(targetDir), { recursive: true });

  // Download zipball from GitHub API
  const zipUrl = `https://api.github.com/repos/${owner}/${repo}/zipball/${branch}`;
  const res = await fetch(zipUrl, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'User-Agent': 'API-Impact-Analyzer-App',
      'Accept': 'application/vnd.github.v3+json'
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to download repository content from GitHub: ${res.statusText}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  fs.writeFileSync(zipPath, buffer);

  // Clean existing target dir if any
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.mkdirSync(targetDir, { recursive: true });

  // Unzip archive into target directory
  try {
    execSync(`unzip -q "${zipPath}" -d "${targetDir}_tmp"`);
    // GitHub zipball creates a top-level wrapper folder (e.g., owner-repo-hash)
    const extractedItems = fs.readdirSync(`${targetDir}_tmp`);
    if (extractedItems.length === 1 && fs.statSync(path.join(`${targetDir}_tmp`, extractedItems[0])).isDirectory()) {
      const wrapperDir = path.join(`${targetDir}_tmp`, extractedItems[0]);
      execSync(`cp -R "${wrapperDir}/"* "${targetDir}/" 2>/dev/null || cp -R "${wrapperDir}/." "${targetDir}/"`);
    } else {
      execSync(`cp -R "${targetDir}_tmp/"* "${targetDir}/"`);
    }
  } catch (err: any) {
    console.error('Error extracting zipball:', err);
    throw new Error(`Failed to extract repository archive: ${err.message}`);
  } finally {
    // Clean up temporary zip and temp folder
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    if (fs.existsSync(`${targetDir}_tmp`)) fs.rmSync(`${targetDir}_tmp`, { recursive: true, force: true });
  }

  return targetDir;
}
