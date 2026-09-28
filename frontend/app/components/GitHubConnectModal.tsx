'use client';

import React, { useState, useEffect } from 'react';
import { Github, Key, CheckCircle2, GitBranch, RefreshCw, X, FolderGit2, ArrowRight, ShieldCheck } from 'lucide-react';

interface GitHubConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiBase: string;
  onSelectRepo: (data: { token: string; owner: string; repo: string; branch: string }) => void;
  isLoading: boolean;
}

export function GitHubConnectModal({
  isOpen,
  onClose,
  apiBase,
  onSelectRepo,
  isLoading
}: GitHubConnectModalProps) {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<any>(null);
  const [repos, setRepos] = useState<any[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<any>(null);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>('main');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isFetchingRepos, setIsFetchingRepos] = useState(false);
  const [isFetchingBranches, setIsFetchingBranches] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');

  // Load saved token on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('github_pat_token');
    if (savedToken) {
      setToken(savedToken);
      handleConnect(savedToken);
    }
  }, []);

  const handleConnect = async (tokenToUse: string) => {
    if (!tokenToUse.trim()) return;
    setIsConnecting(true);
    setError(null);

    try {
      const res = await fetch(`${apiBase}/github/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenToUse.trim() })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to connect to GitHub');

      setUser(data.user);
      localStorage.setItem('github_pat_token', tokenToUse.trim());
      fetchRepos(tokenToUse.trim());
    } catch (err: any) {
      setError(err.message);
      setUser(null);
    } finally {
      setIsConnecting(false);
    }
  };

  const fetchRepos = async (authToken: string) => {
    setIsFetchingRepos(true);
    try {
      const res = await fetch(`${apiBase}/github/repos`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to list repositories');
      setRepos(data.repos || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsFetchingRepos(false);
    }
  };

  const handleSelectRepo = async (repo: any) => {
    setSelectedRepo(repo);
    setSelectedBranch(repo.defaultBranch || 'main');
    setIsFetchingBranches(true);

    try {
      const res = await fetch(
        `${apiBase}/github/branches?owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(repo.name)}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      const data = await res.json();
      if (res.ok && data.branches) {
        setBranches(data.branches);
      } else {
        setBranches([{ name: repo.defaultBranch || 'main' }]);
      }
    } catch (err) {
      setBranches([{ name: repo.defaultBranch || 'main' }]);
    } finally {
      setIsFetchingBranches(false);
    }
  };

  const handleStartAnalysis = () => {
    if (!selectedRepo) return;
    onSelectRepo({
      token,
      owner: selectedRepo.owner,
      repo: selectedRepo.name,
      branch: selectedBranch
    });
    onClose();
  };

  if (!isOpen) return null;

  const filteredRepos = repos.filter(r =>
    r.fullName.toLowerCase().includes(searchFilter.toLowerCase()) ||
    (r.description && r.description.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-indigo-400">
              <Github className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                Connect GitHub Repository
              </h2>
              <p className="text-xs text-slate-400">Import and analyze public or private GitHub repos</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Step 1: Token Authentication */}
          <div className="space-y-3">
            <label className="block text-xs font-mono text-slate-300">
              GITHUB PERSONAL ACCESS TOKEN (PAT)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Key className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 font-mono text-xs focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>
              <button
                onClick={() => handleConnect(token)}
                disabled={isConnecting || !token}
                className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-xs flex items-center gap-2 transition-colors cursor-pointer"
              >
                {isConnecting ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Connect'}
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Token is sent securely to your local backend and used only to fetch repository contents.</span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {/* User Profile Connected */}
          {user && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img src={user.avatarUrl} alt={user.login} className="w-10 h-10 rounded-full border border-slate-700" />
                <div>
                  <div className="font-bold text-slate-100 text-sm flex items-center gap-1.5">
                    {user.name} <span className="text-xs font-mono font-normal text-slate-400">(@{user.login})</span>
                  </div>
                  <div className="text-xs text-slate-400">{user.publicRepos} public repositories</div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-mono flex items-center gap-1 border border-emerald-500/20">
                <CheckCircle2 className="w-3.5 h-3.5" /> Authenticated
              </span>
            </div>
          )}

          {/* Step 2: Repository List & Selection */}
          {user && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono text-slate-300">SELECT REPOSITORY</label>
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter repos..."
                  className="px-3 py-1 rounded bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {isFetchingRepos ? (
                <div className="p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" /> Fetching your GitHub repositories...
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {filteredRepos.map((repo) => {
                    const isSelected = selectedRepo?.id === repo.id;
                    return (
                      <div
                        key={repo.id}
                        onClick={() => handleSelectRepo(repo)}
                        className={`p-3 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-between ${
                          isSelected
                            ? 'bg-indigo-600/15 border-indigo-500/50 text-indigo-200'
                            : 'bg-slate-950/60 border-slate-800/80 hover:bg-slate-800/60 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <FolderGit2 className={`w-4 h-4 shrink-0 ${isSelected ? 'text-indigo-400' : 'text-slate-500'}`} />
                          <div className="truncate">
                            <span className="font-bold text-slate-100">{repo.fullName}</span>
                            {repo.description && (
                              <p className="text-[11px] text-slate-400 truncate">{repo.description}</p>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0 ml-2">
                          {repo.private ? 'Private' : 'Public'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 3: Branch Selection */}
          {selectedRepo && (
            <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-indigo-300 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-indigo-400" />
                  Select Branch for Analysis
                </div>
                {isFetchingBranches && <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-400" />}
              </div>

              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-indigo-500/40 text-slate-100 font-mono text-xs focus:outline-none"
              >
                {branches.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-5 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 text-xs font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleStartAnalysis}
            disabled={!selectedRepo || isLoading}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-xs flex items-center gap-2 transition-all shadow-md shadow-indigo-900/30 cursor-pointer"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Fetching & Analyzing Repo...
              </>
            ) : (
              <>
                Start Analysis <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
