'use client';

import React, { useState } from 'react';
import { FolderSearch, Play, CheckCircle2, AlertCircle, FileCode, Server } from 'lucide-react';

interface RepoScannerViewProps {
  onScan: (repoPath: string) => void;
  isLoading: boolean;
  project: any;
  error?: string | null;
}

export function RepoScannerView({ onScan, isLoading, project, error }: RepoScannerViewProps) {
  const [inputPath, setInputPath] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onScan(inputPath.trim() || 'sample');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <FolderSearch className="w-5 h-5 text-indigo-400" />
          Repository Scanner
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Specify a local Node.js / TypeScript repository directory or use the built-in multi-service sample.
        </p>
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
                placeholder="/path/to/your/nodejs-monorepo (Leave blank for sample payment repo)"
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
                    Scanning AST...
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
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-400 border border-slate-700 text-xs font-mono transition-colors"
            >
              Load Sample Payment System Monorepo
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
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="font-bold text-slate-100 text-base">{project.name}</h3>
                <p className="text-xs font-mono text-slate-400">{project.path}</p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-mono">
              Scan Complete
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1">
              <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-indigo-400" />
                Services Detected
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
                <FolderSearch className="w-3.5 h-3.5 text-amber-400" />
                References Extracted
              </div>
              <div className="text-2xl font-bold text-slate-100 font-mono">{project.referencesCount}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
