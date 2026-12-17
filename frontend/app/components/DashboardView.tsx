'use client';

import React from 'react';
import {
  ArrowUpRight,
  FolderSearch,
  Server,
  Globe,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FolderGit2
} from 'lucide-react';
import { TabType } from './Navbar';
import { SurfaceCard } from './MotionPrimitives';
import type { ProjectRecord, ArchitectureSummary, ApiEndpointRecord } from '../types/analyzer';

interface DashboardViewProps {
  project: ProjectRecord | null;
  savedProjects?: ProjectRecord[];
  onSelectProject?: (projectId: string) => void;
  architecture?: ArchitectureSummary | null;
  apis?: ApiEndpointRecord[];
  isCustomProject?: boolean;
  onNavigate: (tab: TabType) => void;
  onLoadSample: () => void;
  isLoading: boolean;
}

const PIPELINE_STEPS = [
  { step: '01', title: 'Topology Profiler', desc: 'Detects monolith, full-stack, or microservices boundaries' },
  { step: '02', title: 'AST & Schema Engine', desc: 'Infers Express, Next.js & OpenAPI/Zod contracts' },
  { step: '03', title: 'Symbol Dataflow', desc: 'Traces hooks, Context, JSX props & TypeScript types' },
  { step: '04', title: 'Field Change Proposal', desc: 'Simulates field renames, removals, or type changes' },
  { step: '05', title: 'Confidence Report', desc: 'Separates direct, indirect & uncertain evidence' }
];

export function DashboardView({
  project,
  savedProjects = [],
  onSelectProject,
  architecture,
  apis = [],
  isCustomProject = false,
  onNavigate,
  onLoadSample,
  isLoading
}: DashboardViewProps) {
  const frameworks = architecture?.detectedFrameworks || project?.detectedFrameworks || [];
  const languages = architecture?.detectedLanguages || project?.detectedLanguages || [];
  const topology =
    architecture?.topology || project?.topology || project?.architectureType || 'Awaiting Scan';
  const unsupportedLangs = project?.analysisCoverage?.unsupportedLanguages ?? [];
  const endpointCount = apis.length || project?.apisCount || 0;

  return (
    <div className="space-y-12">
      {/* Centered Editorial Hero (Inspired by Reference Composition, Adapted to Light Theme) */}
      <section className="pt-4 sm:pt-8 pb-2 text-center max-w-4xl mx-auto space-y-6">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 dark:bg-white/5 border border-slate-200/90 dark:border-amber-400/20 shadow-2xs text-xs font-medium text-slate-600 dark:text-zinc-300 backdrop-blur-xs">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
          <span>
            AST-Driven Contract Intelligence
            {project ? ` • Active: ${project.name}` : ''}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.1]">
            <span className="text-slate-400 dark:text-zinc-500 font-normal">(</span>
            Schema <span className="text-indigo-600 dark:text-amber-400">+</span> Dataflow
            <span className="text-slate-400 dark:text-zinc-500 font-normal">)</span>{' '}
            impact analysis
          </h1>
          <p className="text-xl sm:text-2xl font-medium tracking-tight text-amber-700/85 dark:text-amber-200/90">
            with static AST precision.
          </p>
        </div>

        <p className="text-sm sm:text-base text-slate-500 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed">
          Map REST endpoints, OpenAPI/Zod schemas, and field-level consumers across services, hooks, and UI components before breaking changes ship.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate(project ? 'analyzer' : 'scanner')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-sm font-semibold shadow-sm transition-all cursor-pointer"
          >
            <span>{project ? 'Analyze Contract Changes' : 'Scan a Repository'}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>

          {!isCustomProject ? (
            <button
              type="button"
              onClick={onLoadSample}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/90 hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-zinc-100 text-sm font-semibold shadow-2xs transition-all disabled:opacity-60 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-indigo-600 dark:border-amber-400 border-t-transparent animate-spin" />
                  <span>Scanning Sample...</span>
                </>
              ) : (
                <>
                  <span>Load Sample Repo</span>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/90 hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-zinc-100 text-sm font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <span>Explore {endpointCount} Endpoints</span>
              <ArrowUpRight className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
            </button>
          )}
        </div>
      </section>

      {/* Unified Segmented Telemetry Strip */}
      <SurfaceCard className="p-2 sm:p-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-white/10">
          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Services
              </span>
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {project?.servicesCount ?? 0}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-amber-500/10 border border-indigo-100 dark:border-amber-400/20 flex items-center justify-center">
              <Server className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Endpoints
              </span>
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {endpointCount}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-100 dark:border-cyan-400/20 flex items-center justify-center">
              <Globe className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                AST References
              </span>
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {project?.referencesCount ?? 0}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-100 dark:border-violet-400/20 flex items-center justify-center">
              <Layers className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Topology
              </span>
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate mt-1.5">
                {topology}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-400/20 flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
        </div>

        {(frameworks.length > 0 || languages.length > 0) && (
          <div className="mt-1 pt-3 px-4 pb-2 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 dark:text-zinc-500 font-medium mr-1">Detected stack:</span>
            {frameworks.map((fw) => (
              <span
                key={fw}
                className="px-2.5 py-0.5 rounded-full bg-indigo-50/80 dark:bg-amber-500/15 border border-indigo-200/70 dark:border-amber-400/25 text-indigo-700 dark:text-amber-200 font-medium"
              >
                {fw}
              </span>
            ))}
            {languages.map((lang) => (
              <span
                key={lang}
                className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300 font-mono text-[11px]"
              >
                {lang}
              </span>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Asymmetric Split Bento: Pipeline (7 cols) + Saved Projects (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SurfaceCard className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Static Analysis Pipeline
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Five deterministic stages from repository profiling to field-level impact evidence.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="text-xs font-semibold text-indigo-600 dark:text-amber-300 hover:text-indigo-700 dark:hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>Configure Scan</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 flex items-center gap-3.5 hover:border-indigo-200 dark:hover:border-amber-400/30 transition-colors"
              >
                <span className="w-7 h-7 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-white/10 text-indigo-600 dark:text-amber-400 font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums shadow-2xs">
                  {item.step}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">{item.title}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">{item.desc}</p>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-500/80 shrink-0" />
              </div>
            ))}
          </div>

          {unsupportedLangs.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Partial coverage notice:</span>{' '}
                Unsupported languages detected ({unsupportedLangs.join(', ')}). JS/TS AST analysis completed for supported files.
              </div>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Saved Repositories
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Previously scanned projects persisted in PostgreSQL.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 font-mono text-xs tabular-nums">
              {savedProjects.length}
            </span>
          </div>

          {savedProjects.length > 0 ? (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {savedProjects.map((saved) => {
                const isActive = project?.id === saved.id;
                return (
                  <button
                    key={saved.id}
                    type="button"
                    onClick={() => onSelectProject?.(saved.id)}
                    className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isActive
                        ? 'bg-indigo-50/70 dark:bg-amber-500/10 border-indigo-300 dark:border-amber-400/40 shadow-2xs'
                        : 'bg-slate-50/70 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.07] hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FolderGit2
                          className={`w-4 h-4 shrink-0 ${
                            isActive
                              ? 'text-indigo-600 dark:text-amber-400'
                              : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        />
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {saved.name}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-600 dark:bg-amber-400 text-white dark:text-zinc-950 text-[10px] font-semibold">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 truncate mt-1">
                        {saved.path}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono font-semibold text-slate-700 dark:text-zinc-200 tabular-nums block">
                        {saved.apisCount ?? 0} APIs
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                        {saved.topology || saved.architectureType || 'Project'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-dashed border-slate-200 dark:border-white/10 px-4">
              <FolderGit2 className="w-6 h-6 text-slate-400 dark:text-zinc-500 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">No Saved Projects Yet</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                Scan a local directory or GitHub repository to persist it here.
              </p>
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
