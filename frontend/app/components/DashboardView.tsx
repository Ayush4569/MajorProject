'use client';

import React from 'react';
import {
  Server,
  Code,
  Network,
  ShieldCheck,
  ArrowRight,
  FolderSearch,
  GitCommit,
  CheckCircle2,
  Cpu,
  Sparkles
} from 'lucide-react';
import { TabType } from './Navbar';
import { StaggerGrid, StaggerItem, SurfaceCard } from './MotionPrimitives';

interface DashboardViewProps {
  project: any;
  architecture?: any;
  apis?: any[];
  onNavigate: (tab: TabType) => void;
  onLoadSample: () => void;
  isLoading: boolean;
}

export function DashboardView({
  project,
  architecture,
  apis = [],
  onNavigate,
  onLoadSample,
  isLoading
}: DashboardViewProps) {
  const pipelineSteps = [
    { step: '01', title: 'Topology Profiler', desc: 'Detect monolith, full-stack, or microservices' },
    { step: '02', title: 'AST & Schema Engine', desc: 'Infer Express & Next.js response trees' },
    { step: '03', title: 'Cross-File Dataflow', desc: 'Trace hooks, Context & HTTP clients' },
    { step: '04', title: 'Field Change Proposal', desc: 'Simulate renames, removals, or type edits' },
    { step: '05', title: 'Impact Evidence', desc: 'Direct, indirect & uncertain breakdown' }
  ];

  const frameworks: string[] = architecture?.detectedFrameworks || project?.detectedFrameworks || [];
  const languages: string[] = architecture?.detectedLanguages || project?.detectedLanguages || [];

  return (
    <div className="space-y-6">
      {/* Immersive Dark-Mesh Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-hero-mesh text-white p-6 sm:p-8 shadow-lg shadow-indigo-950/15 border border-slate-800/80">
        <div className="absolute inset-0 bg-subtle-grid pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-medium backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              Static AST Contract &amp; Dependency Intelligence
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Predict breaking API changes before they ship.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Automatically map REST endpoints, recursive response schemas, and field-level consumers across services, hooks, and UI components.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoadSample}
              disabled={isLoading}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 disabled:opacity-60 text-white font-medium text-sm flex items-center gap-2 transition-all shadow-md shadow-indigo-950/50 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  Scanning...
                </>
              ) : (
                <>
                  Load Sample Repo
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-medium text-sm flex items-center gap-2 transition-colors backdrop-blur-xs cursor-pointer"
            >
              <FolderSearch className="w-4 h-4 text-cyan-300" />
              Scan Local / GitHub
            </button>
          </div>
        </div>
      </section>

      {/* Staggered KPI Metrics */}
      <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StaggerItem>
          <SurfaceCard hover className="p-5 relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Services</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center">
                <Server className="w-4 h-4 text-indigo-600" />
              </div>
            </div>
            {isLoading && !project ? (
              <div className="h-8 w-16 bg-slate-100 rounded animate-pulse mt-3" />
            ) : (
              <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                {project ? project.servicesCount : 0}
              </div>
            )}
            <p className="text-xs text-slate-500 mt-1">Workspaces &amp; service units</p>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard hover className="p-5 relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Discovered APIs</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                <Code className="w-4 h-4 text-emerald-600" />
              </div>
            </div>
            {isLoading && !project ? (
              <div className="h-8 w-16 bg-slate-100 rounded animate-pulse mt-3" />
            ) : (
              <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                {project ? project.apisCount : 0}
              </div>
            )}
            <p className="text-xs text-slate-500 mt-1">Express &amp; Next.js routes</p>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard hover className="p-5 relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">References</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center">
                <Network className="w-4 h-4 text-amber-600" />
              </div>
            </div>
            {isLoading && !project ? (
              <div className="h-8 w-16 bg-slate-100 rounded animate-pulse mt-3" />
            ) : (
              <div className="text-3xl font-bold text-slate-900 font-mono mt-2">
                {project ? project.referencesCount : 0}
              </div>
            )}
            <p className="text-xs text-slate-500 mt-1">Field-level consumer links</p>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard hover className="p-5 relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-cyan-500 to-blue-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Target</span>
              <div className="w-8 h-8 rounded-lg bg-cyan-50 border border-cyan-100 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-cyan-600" />
              </div>
            </div>
            <div className="text-base font-bold text-slate-900 mt-2.5 truncate">
              {project ? project.name : 'No Repo Loaded'}
            </div>
            <p className="text-xs text-indigo-600 mt-1 font-mono font-medium">
              {project?.topology || project?.architectureType || 'Awaiting scan'}
            </p>
          </SurfaceCard>
        </StaggerItem>
      </StaggerGrid>

      {/* Asymmetric Two-Column Lower Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Telemetry & Recent Endpoints */}
        <SurfaceCard className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-600" />
                Repository Telemetry &amp; Endpoints
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Detected stack and sample discovered routes in the active project
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer shrink-0"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {(languages.length > 0 || frameworks.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {languages.map((lang) => (
                <span
                  key={lang}
                  className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-mono"
                >
                  {lang}
                </span>
              ))}
              {frameworks.map((fw) => (
                <span
                  key={fw}
                  className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[11px] font-mono"
                >
                  {fw}
                </span>
              ))}
            </div>
          )}

          {apis.length > 0 ? (
            <div className="space-y-2">
              {apis.slice(0, 4).map((api) => (
                <div
                  key={api.id}
                  onClick={() => onNavigate('catalog')}
                  className="p-3 rounded-xl bg-slate-50/80 hover:bg-indigo-50/40 border border-slate-200/80 hover:border-indigo-200 transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono font-semibold text-indigo-700 shrink-0">
                      {api.method}
                    </span>
                    <span className="font-mono text-xs font-medium text-slate-800 truncate">
                      {api.endpoint}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">
                    {api.responseFields?.length || 0} fields
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200/80 text-center text-xs text-slate-500">
              Scan a repository to inspect discovered endpoints and field schemas.
            </div>
          )}

          {/* Contextual Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="text-left p-4 rounded-xl bg-gradient-to-br from-slate-50 to-indigo-50/40 border border-slate-200 hover:border-indigo-300 transition-all cursor-pointer group flex items-center justify-between"
            >
              <div>
                <div className="font-semibold text-slate-900 text-xs">Service Catalog</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Browse endpoints &amp; schemas</div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('analyzer')}
              className="text-left p-4 rounded-xl bg-gradient-to-br from-slate-50 to-violet-50/50 border border-slate-200 hover:border-violet-300 transition-all cursor-pointer group flex items-center justify-between"
            >
              <div>
                <div className="font-semibold text-slate-900 text-xs">Change Analyzer</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Simulate field-level edits</div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all" />
            </button>
          </div>
        </SurfaceCard>

        {/* Right: 5-Stage Pipeline */}
        <SurfaceCard className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              AST Analysis Pipeline
            </h2>
            <span className="text-[11px] font-mono text-slate-500">5 Stages</span>
          </div>

          <div className="space-y-2.5">
            {pipelineSteps.map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/70"
              >
                <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-[10px] font-mono font-semibold shrink-0 mt-0.5">
                  {item.step}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
