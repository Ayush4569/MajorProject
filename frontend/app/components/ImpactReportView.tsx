'use client';

import React from 'react';
import {
  ShieldAlert,
  Server,
  FileCode,
  GitCommit,
  ArrowRight,
  FileText,
  Code,
  AlertTriangle,
  Flame,
  Info,
  Layers,
  RotateCcw
} from 'lucide-react';
import { StaggerGrid, StaggerItem, SurfaceCard } from './MotionPrimitives';
import type { ImpactReport, ImpactSeverity } from '../types/analyzer';

interface ImpactReportViewProps {
  report: ImpactReport | null;
  onNewAnalysis: () => void;
}

function getSeverityStyle(severity: ImpactSeverity | string) {
  switch (severity) {
    case 'CRITICAL':
      return {
        badge: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
        icon: <Flame className="w-5 h-5 text-rose-300" />
      };
    case 'HIGH':
      return {
        badge: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
        icon: <AlertTriangle className="w-5 h-5 text-amber-300" />
      };
    case 'MEDIUM':
      return {
        badge: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40',
        icon: <AlertTriangle className="w-5 h-5 text-yellow-300" />
      };
    default:
      return {
        badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
        icon: <Info className="w-5 h-5 text-emerald-300" />
      };
  }
}

export function ImpactReportView({ report, onNewAnalysis }: ImpactReportViewProps) {
  if (!report) {
    return (
      <SurfaceCard className="p-12 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-amber-500/10 border border-indigo-100 dark:border-amber-400/20 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6 text-indigo-600 dark:text-amber-400" />
        </div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">No Active Impact Report</h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
          Select an API endpoint and propose a change in the Change Analyzer to generate an evidence-backed impact report.
        </p>
        <button
          type="button"
          onClick={onNewAnalysis}
          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-medium text-xs transition-all cursor-pointer shadow-xs"
        >
          Go to Change Analyzer
        </button>
      </SurfaceCard>
    );
  }

  const sev = getSeverityStyle(report.severity);
  const directlyAffected = report.directlyAffectedFiles || report.affectedFiles;
  const indirectlyAffected = report.indirectlyAffectedFiles || [];
  const uncertainFiles = report.uncertainFiles || [];

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <section className="relative overflow-hidden rounded-2xl bg-hero-mesh text-white p-6 sm:p-7 shadow-lg border border-slate-800/80 space-y-5">
        <div className="absolute inset-0 bg-subtle-grid pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
              <span>REPORT:</span>
              <span className="text-cyan-300 font-semibold">{report.id}</span>
              <span>•</span>
              <span>{new Date(report.createdAt).toLocaleTimeString()}</span>
              {report.architectureType && (
                <span className="px-2 py-0.5 rounded bg-white/10 text-indigo-200 border border-white/10 text-[10px] flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  {report.architectureType}
                </span>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white flex flex-wrap items-center gap-2">
              <GitCommit className="w-5 h-5 text-indigo-300 shrink-0" />
              <span>Proposed Change:</span>
              <span className="text-cyan-300 font-mono break-all">
                {report.proposedChange.apiEndpoint || report.proposedChange.apiId}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              <span className="font-mono font-semibold text-amber-300">
                [{report.proposedChange.changeType}]
              </span>{' '}
              {report.proposedChange.targetField ? `field '${report.proposedChange.targetField}'` : ''}{' '}
              {report.proposedChange.newField ? `→ '${report.proposedChange.newField}'` : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
            <div className={`px-4 py-2.5 rounded-xl border flex items-center gap-3 backdrop-blur-xs ${sev.badge}`}>
              {sev.icon}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">Risk Level</div>
                <div className="text-base font-bold font-mono">{report.severity}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={onNewAnalysis}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Analysis</span>
            </button>
          </div>
        </div>

        <div className="relative z-10 p-3.5 rounded-xl bg-slate-950/60 border border-white/10 text-xs sm:text-sm text-slate-200 font-mono leading-relaxed">
          {report.summary}
        </div>
      </section>

      {/* Metrics Row */}
      <StaggerGrid className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
              Services Affected
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {report.affectedServices.length}
            </div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              Directly Affected
            </div>
            <div className="text-2xl font-bold text-rose-700 dark:text-rose-400 font-mono tabular-nums">
              {directlyAffected.length}
            </div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Indirectly Affected
            </div>
            <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
              {indirectlyAffected.length}
            </div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Code Evidence
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {report.evidence.length}
            </div>
          </SurfaceCard>
        </StaggerItem>
      </StaggerGrid>

      {/* Direct & Indirect Files */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SurfaceCard className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileCode className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            Directly Affected Files ({directlyAffected.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Files directly referencing the modified field or API endpoint.
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {directlyAffected.length > 0 ? (
              directlyAffected.map((file) => (
                <div
                  key={file}
                  className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-400/25 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <span className="text-slate-900 dark:text-zinc-100 font-medium truncate">{file}</span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] shrink-0">
                    Direct
                  </span>
                </div>
              ))
            ) : (
              <div className="p-3 text-slate-400 dark:text-zinc-500 text-xs font-mono">No directly affected files</div>
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            Indirectly Affected Files ({indirectlyAffected.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Upstream modules, pages, or controllers importing directly affected files.
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {indirectlyAffected.length > 0 ? (
              indirectlyAffected.map((file) => (
                <div
                  key={file}
                  className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <span className="text-slate-900 dark:text-zinc-100 font-medium truncate">{file}</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] shrink-0">
                    Indirect
                  </span>
                </div>
              ))
            ) : (
              <div className="p-3 text-slate-400 dark:text-zinc-500 text-xs font-mono">No indirectly affected files</div>
            )}
          </div>
        </SurfaceCard>
      </div>

      {/* Uncertain / Forwarding Files */}
      {uncertainFiles.length > 0 && (
        <SurfaceCard className="p-5 bg-amber-50/80 border-amber-200 space-y-2.5">
          <h2 className="text-sm font-semibold text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Uncertain / Manual Verification Recommended ({uncertainFiles.length})
          </h2>
          <p className="text-xs text-amber-800">
            Files that forward or spread the parent response object without statically referencing a specific field:
          </p>
          <div className="flex flex-wrap gap-2 pt-0.5">
            {uncertainFiles.map((file) => (
              <span
                key={file}
                className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 text-xs font-mono"
              >
                {file}
              </span>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* Dependency Path Flow */}
      <SurfaceCard className="p-5 space-y-3.5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <GitCommit className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
          Dependency Path Traversal ({report.dependencyPath.length} steps)
        </h2>

        <div className="space-y-2.5">
          {report.dependencyPath.map((step) => (
            <div
              key={`${step.step}-${step.from}-${step.to}`}
              className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-amber-500 dark:to-orange-500 text-white dark:text-zinc-950 font-mono font-semibold flex items-center justify-center shrink-0 tabular-nums">
                  {step.step}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div className="font-mono text-slate-900 dark:text-zinc-100 font-medium flex flex-wrap items-center gap-1.5">
                    <span className="break-all">{step.from}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                    <span className="text-indigo-700 dark:text-amber-300 break-all">{step.to}</span>
                  </div>
                  <p className="text-slate-600 dark:text-zinc-400 text-xs">{step.description}</p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-white/10 font-mono text-[10px] shrink-0 self-start sm:self-auto">
                {step.relationship}
              </span>
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* Code Evidence */}
      <SurfaceCard className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Code className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Code Evidence ({report.evidence.length})
        </h2>

        <div className="space-y-3">
          {report.evidence.map((ev, idx) => (
            <div
              key={`${ev.filePath}-${ev.lineNumber}-${idx}`}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-white dark:bg-zinc-900/80 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-amber-500/15 text-indigo-700 dark:text-amber-200 font-medium">
                    {ev.serviceName}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {ev.filePath}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 font-mono text-[11px] tabular-nums">
                    L{ev.lineNumber}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {ev.provenance && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 font-mono text-[10px]">
                      {ev.provenance}
                    </span>
                  )}
                  {ev.confidence && (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        ev.confidence === 'CONFIRMED'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-400/25'
                          : ev.confidence === 'PROBABLE'
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-400/25'
                          : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-400/25'
                      }`}
                    >
                      {ev.confidence}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-2">
                <p className="text-xs text-slate-700 dark:text-zinc-300">{ev.description}</p>
                {ev.confidenceReason && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Confidence basis: {ev.confidenceReason}
                  </p>
                )}
                {ev.snippet && (
                  <pre className="p-3 rounded-lg bg-slate-900 dark:bg-black/80 border border-transparent dark:border-white/10 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                    <code>{ev.snippet}</code>
                  </pre>
                )}
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}
