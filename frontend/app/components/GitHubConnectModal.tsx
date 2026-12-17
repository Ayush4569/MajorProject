'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Github,
  Key,
  CheckCircle2,
  GitBranch,
  RefreshCw,
  X,
  FolderGit2,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import type { GitHubUser, GitHubRepo, GitHubBranch } from '../types/analyzer';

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
  const [user, setUser] = useState<GitHubUser | null>(null);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>('main');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isFetchingRepos, setIsFetchingRepos] = useState(false);
  const [isFetchingBranches, setIsFetchingBranches] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');

  const fetchRepos = useCallback(
    async (authToken: string) => {
      setIsFetchingRepos(true);
      try {
        const res = await fetch(`${apiBase}/github/repos`, {
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = (await res.json()) as { error?: string; repos?: GitHubRepo[] };
        if (!res.ok) throw new Error(data.error || 'Failed to list repositories');
        setRepos(data.repos || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to list repositories');
      } finally {
        setIsFetchingRepos(false);
      }
    },
    [apiBase]
  );

  const handleConnect = useCallback(
    async (tokenToUse: string) => {
      if (!tokenToUse.trim()) return;
      setIsConnecting(true);
      setError(null);

      try {
        const res = await fetch(`${apiBase}/github/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokenToUse.trim() })
        });

        const data = (await res.json()) as { error?: string; user: GitHubUser };
        if (!res.ok) throw new Error(data.error || 'Failed to connect to GitHub');

        setUser(data.user);
        localStorage.setItem('github_pat_token', tokenToUse.trim());
        await fetchRepos(tokenToUse.trim());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to connect to GitHub');
        setUser(null);
      } finally {
        setIsConnecting(false);
      }
    },
    [apiBase, fetchRepos]
  );

  useEffect(() => {
    const savedToken = localStorage.getItem('github_pat_token');
    if (savedToken) {
      queueMicrotask(() => {
        setToken(savedToken);
        void handleConnect(savedToken);
      });
    }
  }, [handleConnect]);

  const handleSelectRepo = async (repo: GitHubRepo) => {
    setSelectedRepo(repo);
    setSelectedBranch(repo.defaultBranch || 'main');
    setIsFetchingBranches(true);

    try {
      const res = await fetch(
        `${apiBase}/github/branches?owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(repo.name)}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      const data = (await res.json()) as { branches?: GitHubBranch[] };
      if (res.ok && data.branches) {
        setBranches(data.branches);
      } else {
        setBranches([{ name: repo.defaultBranch || 'main', protected: false }]);
      }
    } catch {
      setBranches([{ name: repo.defaultBranch || 'main', protected: false }]);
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

  const filteredRepos = repos.filter(
    (r) =>
      r.fullName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (r.description && r.description.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Dark Brand Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-[#0b1120] text-white border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-sm">
                  <Github className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold">Connect GitHub Repository</h2>
                  <p className="text-xs text-slate-400">Import public or private repos via Personal Access Token</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  GitHub Personal Access Token (PAT)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Key className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="password"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                      className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 font-mono text-xs focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConnect(token)}
                    disabled={isConnecting || !token}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 text-white font-medium text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
                  >
                    {isConnecting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Connect'}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Token is transmitted only to your local backend to fetch repository archives.</span>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {error}
                </div>
              )}

              {user && (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-slate-50 to-indigo-50/40 border border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={user.avatarUrl}
                      alt={user.login}
                      className="w-9 h-9 rounded-full border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 text-sm truncate">
                        {user.name}{' '}
                        <span className="text-xs font-mono font-normal text-slate-500">(@{user.login})</span>
                      </div>
                      <div className="text-xs text-slate-500">{user.publicRepos} public repositories</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium flex items-center gap-1 border border-emerald-200 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Connected
                  </span>
                </div>
              )}

              {user && (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Select Repository
                    </label>
                    <input
                      type="text"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Filter repositories..."
                      className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  {isFetchingRepos ? (
                    <div className="p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                      Fetching repositories...
                    </div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      {filteredRepos.map((repo) => {
                        const isSelected = selectedRepo?.id === repo.id;
                        return (
                          <button
                            key={repo.id}
                            type="button"
                            onClick={() => handleSelectRepo(repo)}
                            className={`w-full text-left p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'bg-indigo-50 border-indigo-300 text-indigo-950 shadow-2xs'
                                : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FolderGit2
                                className={`w-4 h-4 shrink-0 ${isSelected ? 'text-indigo-600' : 'text-slate-400'}`}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">{repo.fullName}</div>
                                {repo.description && (
                                  <p className="text-[11px] text-slate-500 truncate">{repo.description}</p>
                                )}
                              </div>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                              {repo.private ? 'Private' : 'Public'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <AnimatePresence>
                {selectedRepo && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5 overflow-hidden"
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold text-indigo-900 flex items-center gap-2">
                        <GitBranch className="w-4 h-4 text-indigo-600" />
                        Select Branch
                      </div>
                      {isFetchingBranches && <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />}
                    </div>

                    <select
                      value={selectedBranch}
                      onChange={(e) => setSelectedBranch(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-indigo-200 text-slate-900 font-mono text-xs focus:outline-none focus:border-indigo-500"
                    >
                      {branches.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartAnalysis}
                disabled={!selectedRepo || isLoading}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 text-white font-medium text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    Start Analysis
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
