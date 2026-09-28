'use client';

import React, { useState } from 'react';
import { FolderSearch, Play, CheckCircle2, AlertCircle, FileCode, Server, Github, Layers, Cpu } from 'lucide-react';
import { GitHubConnectModal } from './GitHubConnectModal';

interface RepoScannerViewProps {
  onScan: (repoPath: string) => void;
  onGitHubAnalyze: (params: { token: string; owner: string; repo: string; branch: string }) => void;
  isLoading: boolean;
  project: any;
  architecture?: any;
  error?: string | null;
  apiBase: string;
}

export function RepoScannerView({
  onScan,
  onGitHubAnalyze,
  isLoading,
  project,
  architecture,
  error,
  apiBase
}: RepoScannerViewProps) {
  const [inputPath, setInputPath] = useState('');
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onScan(inputPath.trim() || 'sample');
  };

  const activeArch = architecture || (project?.architectureType ? { architectureType: project.architectureType, reasons: project.architectureReasons } : null);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <FolderSearch className="w-5 h-5 text-indigo-400" />
            Repository Scanner
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Analyze Monolithic or Microservice JavaScript repositories from local disk or GitHub.
          </p>
        </div>

        {/* GitHub Import Trigger */}
        <button
          onClick={() => setIsGitHubModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-slate-900 border border-indigo-500/40 hover:border-indigo-500 text-indigo-300 hover:text-indigo-200 font-medium text-xs flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-indigo-950/40 self-start sm:self-auto"
        >
          <Github className="w-4 h-4 text-indigo-400" />
          Connect GitHub Repo
        </button>
      </div>

      {/* Path Input Form */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4 shadow-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono text-slate-300 mb-2">
              LOCAL REPOSITORY ABSOLUTE PATH
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={inputPath}
                onChange={(e) => setInputPath(e.target.value)}
                placeholder="/path/to/your/nodejs-monolith-or-microservices (Leave blank for sample repo)"
                className="flex-1 px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 font-mono text-sm focus:outline-none focus:border-indigo-500 transition-colors"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-indigo-900/30"
              >
                {isLoading ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></span>
                    Scanning AST & Tiers...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Start Scan
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-mono text-slate-500">Presets:</span>
            <button
              type="button"
              onClick={() => {
                setInputPath('sample');
                onScan('sample');
              }}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-400 border border-slate-700 text-xs font-mono transition-colors cursor-pointer"
            >
              Load Sample Payment Monorepo
            </button>
          </div>
        </form>

        {error && (
          <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-3">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Current Scan Results */}
      {project && (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-4 gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <h3 className="font-bold text-slate-100 text-base flex items-center gap-2">
                  {project.name}
                  {project.isGitHub && (
                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-mono border border-indigo-500/30">
                      GitHub ({project.githubBranch})
                    </span>
                  )}
                </h3>
                <p className="text-xs font-mono text-slate-400 truncate max-w-xl">{project.path}</p>
              </div>
            </div>

            {activeArch && (
              <span className={`px-3 py-1.5 rounded-lg border text-xs font-mono flex items-center gap-1.5 self-start sm:self-auto ${
                activeArch.architectureType === 'MONOLITH'
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
              }`}>
                <Layers className="w-3.5 h-3.5" />
                {activeArch.architectureType === 'MONOLITH' ? 'Monolithic Application' : 'Microservices Architecture'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
              <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-indigo-400" />
                Services / Modules Detected
              </div>
              <div className="text-2xl font-bold text-slate-100 font-mono">{project.servicesCount}</div>
            </div>

            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
              <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                <FileCode className="w-3.5 h-3.5 text-emerald-400" />
                Discovered APIs
              </div>
              <div className="text-2xl font-bold text-slate-100 font-mono">{project.apisCount}</div>
            </div>

            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
              <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-amber-400" />
                Dependencies Extracted
              </div>
              <div className="text-2xl font-bold text-slate-100 font-mono">{project.referencesCount}</div>
            </div>
          </div>

          {activeArch?.reasons && activeArch.reasons.length > 0 && (
            <div className="mt-3 p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs space-y-1">
              <div className="font-mono text-slate-400 font-semibold text-[11px]">ARCHITECTURE DETECTION HEURISTICS</div>
              <ul className="list-disc list-inside text-slate-400 space-y-0.5 font-mono text-[11px]">
                {activeArch.reasons.map((reason: string, idx: number) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* GitHub Connect Modal */}
      <GitHubConnectModal
        isOpen={isGitHubModalOpen}
        onClose={() => setIsGitHubModalOpen(false)}
        apiBase={apiBase}
        onSelectRepo={onGitHubAnalyze}
        isLoading={isLoading}
      />
    </div>
  );
}
