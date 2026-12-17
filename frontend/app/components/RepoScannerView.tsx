'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FolderSearch,
  Play,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Server,
  Github,
  Layers,
  Cpu,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { GitHubConnectModal } from './GitHubConnectModal';
import { SurfaceCard } from './MotionPrimitives';
import type { ProjectRecord, ArchitectureSummary } from '../types/analyzer';

interface RepoScannerViewProps {
  onScan: (repoPath: string) => void;
  onGitHubAnalyze: (params: { token: string; owner: string; repo: string; branch: string }) => void;
  isLoading: boolean;
  project: ProjectRecord | null;
  savedProjects?: ProjectRecord[];
  onSelectProject?: (projectId: string) => void;
  isCustomProject?: boolean;
  architecture?: ArchitectureSummary | null;
  error?: string | null;
  apiBase: string;
}

export function RepoScannerView({
  onScan,
  onGitHubAnalyze,
  isLoading,
  project,
  savedProjects = [],
  onSelectProject,
  isCustomProject = false,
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

  const activeArch: ArchitectureSummary | null =
    architecture ||
    (project?.architectureType
      ? {
          architectureType:
            project.architectureType === 'MICROSERVICES' ? 'MICROSERVICES' : 'MONOLITH',
          topology: project.topology || undefined,
          reasons: project.architectureReasons || undefined,
          detectedFrameworks: project.detectedFrameworks || undefined,
          detectedLanguages: project.detectedLanguages || undefined
        }
      : null);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Ingestion Launchpad */}
      <div className="lg:col-span-5 space-y-4">
        <SurfaceCard className="p-6 space-y-5">
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FolderSearch className="w-5 h-5 text-indigo-600 dark:text-amber-400" />
              Scan Repository
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Analyze any local TypeScript/JavaScript project or import directly from GitHub.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
                Local Absolute Path
              </label>
              <input
                type="text"
                value={inputPath}
                onChange={(e) => setInputPath(e.target.value)}
                placeholder="/path/to/repository (blank = sample)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 font-mono text-xs focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:border-indigo-500 dark:focus:border-amber-400/50 focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-amber-400/20 transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 disabled:opacity-60 text-white dark:text-zinc-950 font-medium text-sm flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  Running AST Scan...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Start Repository Scan
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Quick Sources
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {!isCustomProject && (
                <button
                  type="button"
                  onClick={() => {
                    setInputPath('sample');
                    onScan('sample');
                  }}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] hover:bg-indigo-50/60 dark:hover:bg-amber-500/10 border border-slate-200 dark:border-white/10 hover:border-indigo-200 dark:hover:border-amber-400/30 text-left flex items-center gap-2.5 transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Sample Payment Monorepo</div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">4-service microservice fixture</div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsGitHubModalOpen(true)}
                className="w-full p-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-left flex items-center gap-2.5 transition-all cursor-pointer shadow-xs"
              >
                <Github className="w-4 h-4 text-indigo-300 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">Connect GitHub Repository</div>
                  <div className="text-[11px] text-slate-400">Import public or private repos via PAT</div>
                </div>
              </button>
            </div>
          </div>

          {savedProjects.length > 0 && onSelectProject && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Previously Scanned Projects
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">{savedProjects.length}</span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {savedProjects.map((p) => {
                  const isSelected = project?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectProject(p.id)}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-950 font-semibold'
                          : 'bg-slate-50/80 border-slate-200/80 hover:bg-white text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{p.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {p.topology || p.architectureType || 'MONOLITH'}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono tabular-nums text-slate-600 shrink-0">
                        {p.apisCount ?? 0} APIs
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </SurfaceCard>
      </div>

      {/* Right Column: Scan Telemetry */}
      <div className="lg:col-span-7">
        <AnimatePresence mode="wait">
          {project ? (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <SurfaceCard className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-bold text-slate-900 text-base flex flex-wrap items-center gap-2">
                        <span className="truncate">{project.name}</span>
                        {project.isGitHub && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-mono border border-indigo-200">
                            GitHub • {project.githubBranch}
                          </span>
                        )}
                      </h2>
                      <p className="text-xs font-mono text-slate-500 truncate mt-0.5">{project.path}</p>
                    </div>
                  </div>

                  {activeArch && (
                    <span className="px-3 py-1 rounded-full bg-gradient-to-r from-indigo-50 to-violet-50 text-indigo-700 border border-indigo-200 text-xs font-mono font-semibold flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                      <Layers className="w-3.5 h-3.5" />
                      {activeArch.topology || activeArch.architectureType}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-1">
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <Server className="w-3.5 h-3.5 text-indigo-600" />
                      Services
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {project.servicesCount ?? 0}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-1">
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <FileCode className="w-3.5 h-3.5 text-emerald-600" />
                      Discovered APIs
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {project.apisCount ?? 0}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-1">
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-amber-600" />
                      References
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {project.referencesCount ?? 0}
                    </div>
                  </div>
                </div>

                {project.analysisCoverage?.warnings && project.analysisCoverage.warnings.length > 0 && (
                  <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs space-y-1.5">
                    <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Analysis Coverage Warnings
                    </div>
                    <ul className="list-disc list-inside text-amber-800 space-y-0.5 font-mono text-[11px]">
                      {project.analysisCoverage.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeArch?.reasons && activeArch.reasons.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-2">
                    <div className="font-semibold text-slate-700 text-[11px] uppercase tracking-wider">
                      Architecture Detection Heuristics
                    </div>
                    <ul className="space-y-1 text-slate-600 font-mono text-[11px]">
                      {activeArch.reasons.map((reason, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-indigo-500 mt-0.5">•</span>
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </SurfaceCard>
            </motion.div>
          ) : (
            <SurfaceCard className="p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto">
                <FolderSearch className="w-6 h-6 text-indigo-600" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">Ready to Profile Repository</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Enter a local directory path or connect your GitHub account on the left to begin static AST discovery.
              </p>
            </SurfaceCard>
          )}
        </AnimatePresence>
      </div>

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
