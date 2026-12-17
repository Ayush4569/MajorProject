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
  Layers
} from 'lucide-react';
import { StaggerGrid, StaggerItem, SurfaceCard } from './MotionPrimitives';

interface CodeEvidence {
  serviceId: string;
  serviceName: string;
  filePath: string;
  lineNumber: number;
  snippet: string;
  dependencyType: string;
  provenance?: string;
  confidence?: 'CONFIRMED' | 'PROBABLE' | 'UNCERTAIN';
  confidenceReason?: string;
  description: string;
  isDirect?: boolean;
  isUncertain?: boolean;
}

interface DependencyPathStep {
  step: number;
  from: string;
  to: string;
  relationship: string;
  description: string;
}

interface ImpactReportViewProps {
  report: {
    id: string;
    architectureType?: 'MONOLITH' | 'MICROSERVICES';
    proposedChange: {
      apiId: string;
      apiEndpoint?: string;
      apiMethod?: string;
      changeType: string;
      targetField?: string;
      newField?: string;
      newType?: string;
    };
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    summary: string;
    affectedServices: string[];
    affectedFiles: string[];
    directlyAffectedFiles?: string[];
    indirectlyAffectedFiles?: string[];
    uncertainFiles?: string[];
    dependencyPath: DependencyPathStep[];
    evidence: CodeEvidence[];
    createdAt: string;
  } | null;
  onNewAnalysis: () => void;
}

export function ImpactReportView({ report, onNewAnalysis }: ImpactReportViewProps) {
  if (!report) {
    return (
      <SurfaceCard className="p-12 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6 text-indigo-600" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">No Active Impact Report</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Select an API endpoint and propose a change in the Change Analyzer to generate an evidence-backed impact report.
        </p>
        <button
          type="button"
          onClick={onNewAnalysis}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-medium text-xs transition-all cursor-pointer shadow-xs"
        >
          Go to Change Analyzer
        </button>
      </SurfaceCard>
    );
  }

  const getSeverityStyle = (severity: string) => {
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
  };

  const sev = getSeverityStyle(report.severity);
  const directlyAffected = report.directlyAffectedFiles || report.affectedFiles;
  const indirectlyAffected = report.indirectlyAffectedFiles || [];
  const uncertainFiles = report.uncertainFiles || [];

  return (
    <div className="space-y-6">
      {/* Executive Dark-Mesh Header */}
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
                {report.proposedChange.apiEndpoint}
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

          <div className={`px-4 py-2.5 rounded-xl border flex items-center gap-3 self-start md:self-auto shrink-0 backdrop-blur-xs ${sev.badge}`}>
            {sev.icon}
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">Risk Level</div>
              <div className="text-base font-bold font-mono">{report.severity}</div>
            </div>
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
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-indigo-600" />
              Services Affected
            </div>
            <div className="text-2xl font-bold text-slate-900 font-mono">{report.affectedServices.length}</div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-rose-600" />
              Directly Affected
            </div>
            <div className="text-2xl font-bold text-rose-700 font-mono">{directlyAffected.length}</div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-amber-600" />
              Indirectly Affected
            </div>
            <div className="text-2xl font-bold text-amber-700 font-mono">{indirectlyAffected.length}</div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 space-y-1">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              Code Evidence
            </div>
            <div className="text-2xl font-bold text-slate-900 font-mono">{report.evidence.length}</div>
          </SurfaceCard>
        </StaggerItem>
      </StaggerGrid>

      {/* Direct & Indirect Files */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SurfaceCard className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FileCode className="w-4 h-4 text-rose-600" />
            Directly Affected Files ({directlyAffected.length})
          </h2>
          <p className="text-xs text-slate-500">
            Files directly referencing the modified field or API endpoint.
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {directlyAffected.length > 0 ? (
              directlyAffected.map((file) => (
                <div
                  key={file}
                  className="p-3 rounded-xl bg-rose-50/60 border border-rose-200/80 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <span className="text-slate-900 font-medium truncate">{file}</span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] shrink-0">
                    Direct
                  </span>
                </div>
              ))
            ) : (
              <div className="p-3 text-slate-400 text-xs font-mono">No directly affected files</div>
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <FileCode className="w-4 h-4 text-amber-600" />
            Indirectly Affected Files ({indirectlyAffected.length})
          </h2>
          <p className="text-xs text-slate-500">
            Upstream modules, pages, or controllers importing directly affected files.
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {indirectlyAffected.length > 0 ? (
              indirectlyAffected.map((file) => (
                <div
                  key={file}
                  className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <span className="text-slate-900 font-medium truncate">{file}</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] shrink-0">
                    Indirect
                  </span>
                </div>
              ))
            ) : (
              <div className="p-3 text-slate-400 text-xs font-mono">No indirectly affected files</div>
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
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <GitCommit className="w-4 h-4 text-indigo-600" />
          Dependency Path Traversal ({report.dependencyPath.length} steps)
        </h2>

        <div className="space-y-2.5">
          {report.dependencyPath.map((step) => (
            <div
              key={step.step}
              className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-mono font-semibold flex items-center justify-center shrink-0">
                  {step.step}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div className="font-mono text-slate-900 font-medium flex flex-wrap items-center gap-1.5">
                    <span className="break-all">{step.from}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-indigo-700 break-all">{step.to}</span>
                  </div>
                  <p className="text-slate-600 text-xs">{step.description}</p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-md bg-white text-slate-700 border border-slate-200 font-mono text-[10px] shrink-0 self-start sm:self-auto">
                {step.relationship}
              </span>
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* Source Code Evidence */}
      <SurfaceCard className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Code className="w-4 h-4 text-indigo-600" />
          Source Code Evidence ({report.evidence.length} occurrences)
        </h2>

        <div className="space-y-3.5">
          {report.evidence.map((item, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs min-w-0">
                  <span className="text-indigo-700 font-semibold">{item.serviceName}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-800 break-all">{item.filePath}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-600">Line {item.lineNumber}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                  {item.confidence && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                        item.confidence === 'CONFIRMED'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : item.confidence === 'PROBABLE'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {item.confidence}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                      item.isUncertain
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : item.isDirect === false
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {item.isUncertain
                      ? 'UNCERTAIN FORWARDING'
                      : item.isDirect === false
                        ? 'INDIRECT IMPORT'
                        : item.dependencyType}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-700">{item.description}</p>
              {item.confidenceReason && (
                <p className="text-[11px] font-mono text-slate-500">{item.confidenceReason}</p>
              )}

              <div className="p-3 rounded-xl bg-slate-900 font-mono text-xs text-slate-100 border border-slate-800 overflow-x-auto">
                <div className="flex gap-3 whitespace-pre">
                  <span className="text-slate-500 select-none">{item.lineNumber}</span>
                  <code>{item.snippet}</code>
                </div>
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}
