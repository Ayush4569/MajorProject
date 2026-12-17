'use client';

import React, { useMemo, useState } from 'react';
import {
  Zap,
  AlertTriangle,
  ArrowRight,
  Braces,
  Sparkles,
  Trash2,
  Edit3,
  RefreshCw,
  Ban,
  ChevronRight,
  Loader2,
  CheckCircle2,
  FileCode2
} from 'lucide-react';
import { SurfaceCard, EmptyState } from './MotionPrimitives';
import type {
  ApiEndpointRecord,
  ImpactAnalyzePayload,
  ImpactChangeType
} from '../types/analyzer';

interface ChangeAnalyzerViewProps {
  projectId: string;
  apis: ApiEndpointRecord[];
  initialSelectedApiId?: string;
  isCustomProject?: boolean;
  onAnalyze: (payload: ImpactAnalyzePayload) => void;
  isLoading: boolean;
  error: string | null;
}

interface ChangeTypeOption {
  id: ImpactChangeType;
  label: string;
  shortDesc: string;
  icon: React.ReactNode;
  accent: string;
}

const CHANGE_TYPES: ChangeTypeOption[] = [
  {
    id: 'FIELD_REMOVED',
    label: 'Remove Field',
    shortDesc: 'Delete a property from the response payload',
    icon: <Trash2 className="w-4 h-4" />,
    accent: 'text-rose-600 bg-rose-50 border-rose-200'
  },
  {
    id: 'FIELD_RENAMED',
    label: 'Rename Field',
    shortDesc: 'Change a response property key name',
    icon: <Edit3 className="w-4 h-4" />,
    accent: 'text-amber-600 bg-amber-50 border-amber-200'
  },
  {
    id: 'FIELD_TYPE_CHANGED',
    label: 'Change Field Type',
    shortDesc: 'Alter the data type or structure of a field',
    icon: <RefreshCw className="w-4 h-4" />,
    accent: 'text-indigo-600 bg-indigo-50 border-indigo-200'
  },
  {
    id: 'ENDPOINT_REMOVED',
    label: 'Remove Endpoint',
    shortDesc: 'Deprecate or delete the entire API route',
    icon: <Ban className="w-4 h-4" />,
    accent: 'text-red-700 bg-red-50 border-red-200'
  }
];

interface FieldTreeNode {
  name: string;
  fullPath: string;
  depth: number;
}

function buildFieldTreeNodes(fields: string[]): FieldTreeNode[] {
  const seen = new Set<string>();
  const nodes: FieldTreeNode[] = [];

  for (const raw of fields) {
    const cleaned = raw.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    const parts = cleaned.split('.');
    nodes.push({
      name: parts[parts.length - 1],
      fullPath: cleaned,
      depth: Math.max(0, parts.length - 1)
    });
  }
  return nodes;
}

export function ChangeAnalyzerView({
  projectId,
  apis,
  initialSelectedApiId,
  isCustomProject = false,
  onAnalyze,
  isLoading,
  error
}: ChangeAnalyzerViewProps) {
  const [manualApiId, setManualApiId] = useState<string>('');
  const [changeType, setChangeType] = useState<ImpactChangeType>('FIELD_REMOVED');
  const [targetField, setTargetField] = useState<string>('');
  const [newField, setNewField] = useState<string>('');
  const [newType, setNewType] = useState<string>('string | null');

  const effectiveApiId = useMemo(() => {
    if (manualApiId && apis.some((a) => a.id === manualApiId)) {
      return manualApiId;
    }
    if (initialSelectedApiId && apis.some((a) => a.id === initialSelectedApiId)) {
      return initialSelectedApiId;
    }
    return apis[0]?.id ?? '';
  }, [manualApiId, initialSelectedApiId, apis]);

  const selectedApi = useMemo(
    () => apis.find((a) => a.id === effectiveApiId) ?? null,
    [apis, effectiveApiId]
  );

  const fieldNodes = useMemo(
    () => buildFieldTreeNodes(selectedApi?.responseFields ?? []),
    [selectedApi]
  );

  const activeTargetField = useMemo(() => {
    if (changeType === 'ENDPOINT_REMOVED') return '';
    if (targetField) return targetField;
    return fieldNodes[0]?.fullPath ?? '';
  }, [changeType, targetField, fieldNodes]);

  const canSubmit = useMemo(() => {
    if (!projectId || !effectiveApiId || isLoading) return false;
    if (changeType === 'ENDPOINT_REMOVED') return true;
    if (!activeTargetField.trim()) return false;
    if (changeType === 'FIELD_RENAMED' && !newField.trim()) return false;
    if (changeType === 'FIELD_TYPE_CHANGED' && !newType.trim()) return false;
    return true;
  }, [projectId, effectiveApiId, isLoading, changeType, activeTargetField, newField, newType]);

  const handleApiChange = (nextApiId: string) => {
    setManualApiId(nextApiId);
    const nextApi = apis.find((a) => a.id === nextApiId);
    const firstField = nextApi?.responseFields?.[0] ?? '';
    setTargetField(firstField);
    if (firstField && changeType === 'FIELD_RENAMED') {
      setNewField(`${firstField}_v2`);
    }
  };

  const handleSelectField = (fieldPath: string) => {
    setTargetField(fieldPath);
    if (changeType === 'FIELD_RENAMED' && !newField) {
      const leaf = fieldPath.split('.').pop() ?? fieldPath;
      setNewField(`${leaf}_updated`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const payload: ImpactAnalyzePayload = {
      projectId,
      apiId: effectiveApiId,
      changeType
    };

    if (changeType !== 'ENDPOINT_REMOVED') {
      payload.targetField = activeTargetField.trim();
    }
    if (changeType === 'FIELD_RENAMED') {
      payload.newField = newField.trim();
    }
    if (changeType === 'FIELD_TYPE_CHANGED') {
      payload.newType = newType.trim();
    }

    onAnalyze(payload);
  };

  const handleRunPresetScenario = () => {
    if (apis.length === 0) return;
    const candidate =
      apis.find((a) => (a.responseFields?.length ?? 0) > 0) ?? apis[0];
    const field = candidate.responseFields?.[0] ?? '';
    setManualApiId(candidate.id);
    setChangeType(field ? 'FIELD_REMOVED' : 'ENDPOINT_REMOVED');
    setTargetField(field);
    onAnalyze({
      projectId,
      apiId: candidate.id,
      changeType: field ? 'FIELD_REMOVED' : 'ENDPOINT_REMOVED',
      ...(field ? { targetField: field } : {})
    });
  };

  if (apis.length === 0) {
    return (
      <EmptyState
        icon={<Zap className="w-6 h-6" />}
        title="No Endpoints Available for Analysis"
        description="Scan a project repository or load the sample workspace first so ImpactLens can map your API contracts."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            API Contract Change Analyzer
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Select an endpoint and propose a schema or lifecycle change to trace field-level downstream consumers across the codebase.
          </p>
        </div>

        {!isCustomProject && (
          <button
            type="button"
            onClick={handleRunPresetScenario}
            disabled={isLoading}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold shadow-sm shadow-indigo-500/20 hover:brightness-105 transition-all disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Quick Demo Simulation
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-800 text-sm flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Impact Analysis Failed</p>
            <p className="text-rose-700 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Endpoint & Change Configuration */}
        <div className="lg:col-span-7 space-y-5">
          {/* Step 1: Select Endpoint */}
          <SurfaceCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-amber-400">
                1. Target API Endpoint
              </span>
              <span className="text-xs text-slate-400 dark:text-zinc-500 tabular-nums">
                {apis.length} discovered
              </span>
            </div>

            <select
              value={effectiveApiId}
              onChange={(e) => handleApiChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/90 dark:bg-zinc-950/80 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:focus:ring-amber-400/25 focus:border-indigo-400 dark:focus:border-amber-400/50 transition-all"
            >
              {apis.map((api) => (
                <option key={api.id} value={api.id}>
                  [{api.method.toUpperCase()}] {api.endpoint} — {api.filePath}
                </option>
              ))}
            </select>

            {selectedApi && (
              <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode2 className="w-4 h-4 text-indigo-500 dark:text-amber-400 shrink-0" />
                  <span className="font-mono truncate">{selectedApi.filePath}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedApi.framework && (
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 font-medium text-slate-700 dark:text-zinc-300">
                      {selectedApi.framework}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-amber-500/15 text-indigo-700 dark:text-amber-200 font-mono tabular-nums">
                    Line {selectedApi.lineNumber}
                  </span>
                </div>
              </div>
            )}
          </SurfaceCard>

          {/* Step 2: Select Change Type */}
          <SurfaceCard className="p-5 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-amber-400 block">
              2. Proposed Contract Change
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CHANGE_TYPES.map((opt) => {
                const active = changeType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChangeType(opt.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-50/70 dark:bg-amber-500/10 border-indigo-400 dark:border-amber-400/50 ring-2 ring-indigo-500/15 dark:ring-amber-400/20 shadow-xs'
                        : 'bg-white/80 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-50/70 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`p-1.5 rounded-lg border ${opt.accent}`}>
                          {opt.icon}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                          {opt.label}
                        </span>
                      </div>
                      {active && (
                        <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2 leading-relaxed">
                      {opt.shortDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </SurfaceCard>

          {/* Step 3: Change Parameters */}
          {changeType !== 'ENDPOINT_REMOVED' && (
            <SurfaceCard className="p-5 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-amber-400 block">
                3. Field Parameters
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    Target Response Field
                  </label>
                  <input
                    type="text"
                    value={activeTargetField}
                    onChange={(e) => setTargetField(e.target.value)}
                    placeholder="e.g. email or user.profileImage"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:focus:ring-amber-400/25 focus:border-indigo-400 dark:focus:border-amber-400/50"
                  />
                </div>

                {changeType === 'FIELD_RENAMED' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                      New Field Name
                    </label>
                    <input
                      type="text"
                      value={newField}
                      onChange={(e) => setNewField(e.target.value)}
                      placeholder="e.g. primaryEmail"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:focus:ring-amber-400/25 focus:border-indigo-400 dark:focus:border-amber-400/50"
                    />
                  </div>
                )}

                {changeType === 'FIELD_TYPE_CHANGED' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                      New Field Type
                    </label>
                    <input
                      type="text"
                      value={newType}
                      onChange={(e) => setNewType(e.target.value)}
                      placeholder="e.g. number | null"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:focus:ring-amber-400/25 focus:border-indigo-400 dark:focus:border-amber-400/50"
                    />
                  </div>
                )}
              </div>
            </SurfaceCard>
          )}

          {/* Submit Action */}
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full py-3.5 px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-semibold text-sm shadow-lg active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Tracing AST &amp; Dataflow Consumers...</span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4" />
                <span>Run Field-Level Impact Analysis</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        {/* Right Column: Interactive Field Hierarchy Picker */}
        <div className="lg:col-span-5">
          <SurfaceCard className="p-5 h-full flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Braces className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Response Field Hierarchy
                </h3>
              </div>
              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 tabular-nums">
                {fieldNodes.length} {fieldNodes.length === 1 ? 'field' : 'fields'}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-3 mb-3">
              {changeType === 'ENDPOINT_REMOVED'
                ? 'Endpoint removal impacts every consumer referencing this route regardless of individual fields.'
                : 'Click any inferred response field below to target it for impact tracing.'}
            </p>

            {fieldNodes.length > 0 ? (
              <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                {fieldNodes.map((node) => {
                  const isSelected =
                    changeType !== 'ENDPOINT_REMOVED' &&
                    activeTargetField === node.fullPath;
                  return (
                    <button
                      key={node.fullPath}
                      type="button"
                      disabled={changeType === 'ENDPOINT_REMOVED'}
                      onClick={() => handleSelectField(node.fullPath)}
                      style={{ paddingLeft: `${12 + node.depth * 14}px` }}
                      className={`w-full pr-3 py-2 rounded-xl text-left text-xs font-mono flex items-center justify-between gap-2 transition-all border ${
                        isSelected
                          ? 'bg-indigo-600 dark:bg-amber-400 text-white dark:text-zinc-950 border-indigo-600 dark:border-amber-400 shadow-xs'
                          : 'bg-slate-50/80 dark:bg-white/[0.03] text-slate-700 dark:text-zinc-200 border-slate-200/70 dark:border-white/10 hover:bg-indigo-50/70 dark:hover:bg-amber-500/10 hover:border-indigo-200 dark:hover:border-amber-400/30 disabled:opacity-50'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-indigo-200 dark:text-zinc-800' : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        />
                        <span className="truncate">{node.fullPath}</span>
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-sans font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/20 dark:bg-black/15 text-white dark:text-zinc-950 shrink-0">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-dashed border-slate-200 dark:border-white/10">
                <Braces className="w-6 h-6 text-slate-400 dark:text-zinc-500 mb-2" />
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                  No Static Fields Inferred
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  You can still type a field name manually in the parameter input or analyze full endpoint removal.
                </p>
              </div>
            )}
          </SurfaceCard>
        </div>
      </form>
    </div>
  );
}
