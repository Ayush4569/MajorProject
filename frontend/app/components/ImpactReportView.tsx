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

interface CodeEvidence {
  serviceId: string;
  serviceName: string;
  filePath: string;
  lineNumber: number;
  snippet: string;
  dependencyType: string;
  description: string;
  isDirect?: boolean;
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
    dependencyPath: DependencyPathStep[];
    evidence: CodeEvidence[];
    createdAt: string;
  } | null;
  onNewAnalysis: () => void;
}

export function ImpactReportView({ report, onNewAnalysis }: ImpactReportViewProps) {
  if (!report) {
    return (
      <div className="p-12 rounded-xl bg-slate-900 border border-slate-800 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-slate-600 mx-auto" />
        <h3 className="text-lg font-bold text-slate-200">No Active Impact Report</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Please select an API and run impact analysis in the API Change Analyzer tab to generate an evidence-backed report.
        </p>
        <button
          onClick={onNewAnalysis}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs font-mono transition-colors cursor-pointer"
        >
          Go to API Change Analyzer
        </button>
      </div>
    );
  }

  const getSeverityBadgeClass = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-rose-950/50';
      case 'HIGH':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-amber-950/50';
      case 'MEDIUM':
        return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50 shadow-yellow-950/50';
      default:
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-emerald-950/50';
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return <Flame className="w-5 h-5 text-rose-400" />;
      case 'HIGH':
        return <AlertTriangle className="w-5 h-5 text-amber-400" />;
      case 'MEDIUM':
        return <AlertTriangle className="w-5 h-5 text-yellow-400" />;
      default:
        return <Info className="w-5 h-5 text-emerald-400" />;
    }
  };

  const directlyAffected = report.directlyAffectedFiles || report.affectedFiles;
  const indirectlyAffected = report.indirectlyAffectedFiles || [];

  return (
    <div className="space-y-8">
      {/* Report Header Card */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
              <span>IMPACT REPORT ID:</span>
              <span className="text-indigo-400 font-bold">{report.id}</span>
              <span className="text-slate-600">•</span>
              <span>{new Date(report.createdAt).toLocaleTimeString()}</span>
              {report.architectureType && (
                <span className="ml-2 px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700 text-[10px] flex items-center gap-1">
                  <Layers className="w-3 h-3" /> {report.architectureType}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-100 flex items-center gap-3">
              <GitCommit className="w-6 h-6 text-indigo-400 shrink-0" />
              API Proposed Change: <span className="text-indigo-400 font-mono">{report.proposedChange.apiEndpoint}</span>
            </h1>
            <p className="text-sm text-slate-300">
              Change: <span className="font-mono text-amber-400 font-bold">[{report.proposedChange.changeType}]</span> {report.proposedChange.targetField ? `field '${report.proposedChange.targetField}'` : ''} {report.proposedChange.newField ? `→ '${report.proposedChange.newField}'` : ''}
            </p>
          </div>

          <div className={`px-5 py-3 rounded-xl border text-center flex items-center gap-3 shadow-lg ${getSeverityBadgeClass(report.severity)}`}>
            {getSeverityIcon(report.severity)}
            <div>
              <div className="text-[10px] font-mono tracking-widest text-slate-400">RISK LEVEL</div>
              <div className="text-lg font-black font-mono tracking-wide">{report.severity}</div>
            </div>
          </div>
        </div>

        {/* Summary Banner */}
        <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-300 font-mono leading-relaxed">
          {report.summary}
        </div>

        {/* Impact Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-indigo-400" />
              Services Affected
            </div>
            <div className="text-2xl font-bold text-slate-100 font-mono">
              {report.affectedServices.length}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-rose-400" />
              Directly Affected
            </div>
            <div className="text-2xl font-bold text-rose-300 font-mono">
              {directlyAffected.length}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-amber-400" />
              Indirectly Affected
            </div>
            <div className="text-2xl font-bold text-amber-300 font-mono">
              {indirectlyAffected.length}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-400" />
              Code Evidence
            </div>
            <div className="text-2xl font-bold text-slate-100 font-mono">
              {report.evidence.length}
            </div>
          </div>
        </div>
      </div>

      {/* Affected Modules & Files Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Directly Affected */}
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <FileCode className="w-4 h-4 text-rose-400" />
            Directly Affected Files ({directlyAffected.length})
          </h3>
          <p className="text-xs text-slate-400">Files directly referencing the modified field or API endpoint.</p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {directlyAffected.length > 0 ? (
              directlyAffected.map(file => (
                <div key={file} className="p-3 rounded-lg bg-slate-950 border border-rose-500/30 flex items-center justify-between text-xs font-mono">
                  <span className="text-rose-300 font-semibold">{file}</span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                    Direct Match
                  </span>
                </div>
              ))
            ) : (
              <div className="p-3 text-slate-500 text-xs font-mono">No directly affected files</div>
            )}
          </div>
        </div>

        {/* Indirectly Affected */}
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <FileCode className="w-4 h-4 text-amber-400" />
            Indirectly Affected Files ({indirectlyAffected.length})
          </h3>
          <p className="text-xs text-slate-400">Upstream Controllers, Routes, or Services importing directly affected modules.</p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {indirectlyAffected.length > 0 ? (
              indirectlyAffected.map(file => (
                <div key={file} className="p-3 rounded-lg bg-slate-950 border border-amber-500/30 flex items-center justify-between text-xs font-mono">
                  <span className="text-amber-300 font-semibold">{file}</span>
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                    Indirect Dependency
                  </span>
                </div>
              ))
            ) : (
              <div className="p-3 text-slate-500 text-xs font-mono">No indirectly affected files</div>
            )}
          </div>
        </div>
      </div>

      {/* Dependency Path Flow */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <GitCommit className="w-4 h-4 text-indigo-400" />
          Dependency Path Traversal ({report.dependencyPath.length} steps)
        </h3>

        <div className="space-y-3">
          {report.dependencyPath.map(step => (
            <div key={step.step} className="p-4 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-slate-800 text-indigo-400 font-mono font-bold flex items-center justify-center shrink-0">
                  {step.step}
                </span>
                <div className="space-y-1">
                  <div className="font-mono text-slate-200 font-semibold flex items-center gap-2">
                    <span>{step.from}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-indigo-300">{step.to}</span>
                  </div>
                  <p className="text-slate-400 text-xs">{step.description}</p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded bg-slate-900 text-slate-300 border border-slate-800 font-mono text-[10px] shrink-0">
                {step.relationship}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Source Code Evidence Section */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Code className="w-4 h-4 text-indigo-400" />
          Source Code Evidence ({report.evidence.length} occurrences)
        </h3>

        <div className="space-y-4">
          {report.evidence.map((item, idx) => (
            <div key={idx} className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900 pb-3">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="text-indigo-400 font-bold">{item.serviceName}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-emerald-300">{item.filePath}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-amber-400">Line {item.lineNumber}</span>
                </div>

                <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                  item.isDirect === false
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                    : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                }`}>
                  {item.isDirect === false ? 'INDIRECT IMPORT' : item.dependencyType}
                </span>
              </div>

              <p className="text-xs text-slate-300">{item.description}</p>

              {/* Exact Line Code Snippet */}
              <div className="p-3 rounded-lg bg-slate-900 font-mono text-xs text-amber-300 border border-slate-800/80 overflow-x-auto">
                <div className="flex gap-3">
                  <span className="text-slate-600 select-none">{item.lineNumber}</span>
                  <code>{item.snippet}</code>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
