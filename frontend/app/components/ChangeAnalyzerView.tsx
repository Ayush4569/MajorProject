'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  GitCommit,
  Play,
  AlertCircle,
  Sparkles,
  CheckCircle,
  FolderTree,
  ArrowRight
} from 'lucide-react';
import { SurfaceCard } from './MotionPrimitives';

interface ChangeAnalyzerViewProps {
  projectId: string;
  apis: any[];
  onAnalyze: (payload: {
    projectId: string;
    apiId: string;
    changeType:
      | 'FIELD_RENAMED'
      | 'FIELD_REMOVED'
      | 'ENDPOINT_REMOVED'
      | 'FIELD_TYPE_CHANGED';
    targetField?: string;
    newField?: string;
    newType?: string;
  }) => void;
  isLoading: boolean;
  error?: string | null;
  initialSelectedApiId?: string;
}

export interface FieldTreeNode {
  name: string;
  fullPath: string;
  isObject: boolean;
  depth: number;
  isLastChild: boolean;
  children: FieldTreeNode[];
}

export function buildFieldTree(fields: string[]): FieldTreeNode[] {
  if (!fields || fields.length === 0) return [];

  const sortedFields = [...fields].sort((a, b) => a.localeCompare(b));
  const rootNodes: FieldTreeNode[] = [];
  const nodeMap = new Map<string, FieldTreeNode>();

  for (const pathStr of sortedFields) {
    const parts = pathStr.split('.');
    let currentPath = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const parentPath = currentPath;
      currentPath = currentPath ? `${currentPath}.${part}` : part;

      if (!nodeMap.has(currentPath)) {
        const isObj = sortedFields.some((f) => f.startsWith(`${currentPath}.`));

        const newNode: FieldTreeNode = {
          name: part,
          fullPath: currentPath,
          isObject: isObj,
          depth: i,
          isLastChild: false,
          children: []
        };

        nodeMap.set(currentPath, newNode);

        if (i === 0) {
          rootNodes.push(newNode);
        } else if (nodeMap.has(parentPath)) {
          nodeMap.get(parentPath)!.children.push(newNode);
        }
      }
    }
  }

  function markConnectors(nodes: FieldTreeNode[]) {
    nodes.forEach((node, idx) => {
      node.isLastChild = idx === nodes.length - 1;
      if (node.children.length > 0) {
        markConnectors(node.children);
      }
    });
  }

  markConnectors(rootNodes);
  return rootNodes;
}

export function ChangeAnalyzerView({
  projectId,
  apis,
  onAnalyze,
  isLoading,
  error,
  initialSelectedApiId
}: ChangeAnalyzerViewProps) {
  const [selectedApiId, setSelectedApiId] = useState<string>('');
  const [changeType, setChangeType] = useState<
    | 'FIELD_RENAMED'
    | 'FIELD_REMOVED'
    | 'ENDPOINT_REMOVED'
    | 'FIELD_TYPE_CHANGED'
  >('FIELD_RENAMED');

  const [targetField, setTargetField] = useState<string>('');
  const [newField, setNewField] = useState<string>('');
  const [newType, setNewType] = useState<string>('string');

  const lastInitialApiIdRef = useRef<string | undefined>(undefined);

  const suggestNewField = (field: string) => {
    if (!field) {
      setNewField('');
      return;
    }

    if (field.includes('.')) {
      const parts = field.split('.');
      const last = parts.pop();
      const parent = parts.join('.');

      if (last === 'email') {
        setNewField(`${parent}.emailAddress`);
      } else if (last === 'name') {
        setNewField(`${parent}.fullName`);
      } else if (last === 'status') {
        setNewField(`${parent}.state`);
      } else {
        setNewField(`${parent}.${last}Renamed`);
      }
    } else {
      if (field === 'email') {
        setNewField('emailAddress');
      } else if (field === 'name') {
        setNewField('fullName');
      } else if (field === 'status') {
        setNewField('state');
      } else {
        setNewField(`${field}Renamed`);
      }
    }
  };

  useEffect(() => {
    if (apis.length === 0) {
      setSelectedApiId('');
      setTargetField('');
      setNewField('');
      return;
    }

    const initialSelectionChanged = initialSelectedApiId !== lastInitialApiIdRef.current;

    if (initialSelectionChanged) {
      lastInitialApiIdRef.current = initialSelectedApiId;

      if (initialSelectedApiId) {
        const initialApi = apis.find((api) => api.id === initialSelectedApiId);
        if (initialApi) {
          setSelectedApiId(initialApi.id);
          const firstField = initialApi.responseFields?.[0] ?? '';
          setTargetField(firstField);
          suggestNewField(firstField);
          return;
        }
      }
    }

    const currentApi = selectedApiId ? apis.find((api) => api.id === selectedApiId) : null;
    if (currentApi) return;

    const fallbackApi = apis[0];
    if (fallbackApi) {
      setSelectedApiId(fallbackApi.id);
      const firstField = fallbackApi.responseFields?.[0] ?? '';
      setTargetField(firstField);
      suggestNewField(firstField);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apis, initialSelectedApiId]);

  const selectedApi = useMemo(() => {
    return apis.find((api) => api.id === selectedApiId) || null;
  }, [apis, selectedApiId]);

  const responseFields: string[] = useMemo(
    () => selectedApi?.responseFields ?? [],
    [selectedApi]
  );

  const fieldTree: FieldTreeNode[] = useMemo(
    () => buildFieldTree(responseFields),
    [responseFields]
  );

  const hasFields = responseFields.length > 0;

  const handleSelectApi = (newId: string) => {
    const api = apis.find((a) => a.id === newId);
    if (!api) {
      setSelectedApiId('');
      setTargetField('');
      setNewField('');
      return;
    }

    setSelectedApiId(api.id);
    const firstField = api.responseFields?.[0] ?? '';
    setTargetField(firstField);
    suggestNewField(firstField);
  };

  const handleSelectTargetField = (fieldPath: string) => {
    setTargetField(fieldPath);
    suggestNewField(fieldPath);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApiId) return;

    onAnalyze({
      projectId,
      apiId: selectedApiId,
      changeType,
      targetField: changeType !== 'ENDPOINT_REMOVED' ? targetField : undefined,
      newField: changeType === 'FIELD_RENAMED' ? newField : undefined,
      newType: changeType === 'FIELD_TYPE_CHANGED' ? newType : undefined
    });
  };

  const handlePresetExample = () => {
    const userApi =
      apis.find((a) => a.endpoint.includes('/user') || a.endpoint.includes('/users')) ||
      apis.find((a) => (a.responseFields?.length ?? 0) > 0) ||
      (apis.length > 0 ? apis[0] : null);

    if (userApi) {
      setSelectedApiId(userApi.id);
      setChangeType('FIELD_RENAMED');

      const target =
        userApi.responseFields?.find((x: string) => x.includes('email')) ||
        userApi.responseFields?.find((x: string) => x.includes('name')) ||
        userApi.responseFields?.[0] ||
        'user.email';

      setTargetField(target);
      suggestNewField(target);
    }
  };

  const renderTreeNode = (node: FieldTreeNode) => {
    const isSelected = targetField === node.fullPath;

    return (
      <div key={node.fullPath} className="space-y-1">
        <button
          type="button"
          onClick={() => handleSelectTargetField(node.fullPath)}
          className={`w-full text-left group flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
            isSelected
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 border-transparent text-white font-semibold shadow-xs'
              : 'bg-white border-slate-200/90 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40'
          }`}
          style={{
            marginLeft: `${Math.min(node.depth * 14, 56)}px`,
            width: `calc(100% - ${Math.min(node.depth * 14, 56)}px)`
          }}
        >
          {node.depth > 0 && (
            <span className={`font-mono shrink-0 select-none ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
              {node.isLastChild ? '└──' : '├──'}
            </span>
          )}

          {node.isObject ? (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-amber-300' : 'bg-amber-500'}`}
              title="Nested Object Node"
            />
          ) : (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-cyan-300' : 'bg-emerald-500'}`}
              title="Field Leaf"
            />
          )}

          <span className="truncate">{node.name}</span>

          {node.depth > 0 && (
            <span
              className={`hidden sm:inline text-[10px] ml-auto truncate ${
                isSelected ? 'text-indigo-100' : 'text-slate-400'
              }`}
            >
              {node.fullPath}
            </span>
          )}

          {isSelected && <CheckCircle className="w-3.5 h-3.5 text-white ml-auto sm:ml-2 shrink-0" />}
        </button>

        {node.children.length > 0 && (
          <div className="space-y-1">
            {node.children.map((child) => renderTreeNode(child))}
          </div>
        )}
      </div>
    );
  };

  if (apis.length === 0) {
    return (
      <SurfaceCard className="p-12 flex flex-col items-center justify-center text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
          <GitCommit className="w-6 h-6 text-indigo-600" />
        </div>
        <h2 className="text-slate-900 text-base font-semibold">No APIs Detected Yet</h2>
        <p className="text-slate-500 text-xs max-w-sm">
          Scan a local repository or connect a GitHub repository first to discover endpoints and response schemas.
        </p>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-5">
      {/* Quick Preset Strip */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600/10 via-violet-600/10 to-cyan-500/10 border border-indigo-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <p className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Quick Preset:</span> Load a sample field rename (e.g.{' '}
            <code className="bg-white px-1.5 py-0.5 rounded border border-indigo-200 text-indigo-700 font-mono">
              user.email → user.emailAddress
            </code>
            ) on a detected endpoint.
          </p>
        </div>

        <button
          type="button"
          onClick={handlePresetExample}
          className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors shrink-0 cursor-pointer self-start sm:self-auto shadow-xs"
        >
          Load Preset Example
        </button>
      </div>

      {/* 2-Column Workbench */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Endpoint & Field Tree Explorer */}
        <SurfaceCard className="lg:col-span-6 p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              1. Target API Endpoint ({apis.length} available)
            </label>
            <select
              value={selectedApiId}
              onChange={(e) => handleSelectApi(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono text-xs sm:text-sm focus:outline-none focus:bg-white focus:border-indigo-500 cursor-pointer"
            >
              {apis.map((api) => {
                const serviceName = api.serviceId?.split(':').pop() || api.serviceId || 'service';
                const fields: string[] = api.responseFields ?? [];
                const summary =
                  fields.length > 0
                    ? `${fields.length} field${fields.length > 1 ? 's' : ''}`
                    : 'no fields';

                return (
                  <option key={api.id} value={api.id}>
                    [{api.method}] {api.endpoint} — {serviceName} ({summary})
                  </option>
                );
              })}
            </select>
          </div>

          {selectedApi && (
            <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FolderTree className="w-3.5 h-3.5 text-indigo-600" />
                  Response Field Tree ({responseFields.length})
                </span>
                {targetField && (
                  <span className="text-[11px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                    {targetField}
                  </span>
                )}
              </div>

              {hasFields ? (
                <div className="p-2.5 rounded-xl bg-slate-100/70 border border-slate-200/80 space-y-1 max-h-80 overflow-y-auto">
                  {fieldTree.map((node) => renderTreeNode(node))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 font-mono italic p-1">
                  No response fields auto-detected. Enter a field path manually on the right.
                </p>
              )}
            </div>
          )}
        </SurfaceCard>

        {/* Right: Change Proposal Workbench */}
        <SurfaceCard className="lg:col-span-6 p-5 sm:p-6 space-y-5">
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              2. Proposed Change Type
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'FIELD_RENAMED', label: 'Field Renamed' },
                { id: 'FIELD_REMOVED', label: 'Field Removed' },
                { id: 'ENDPOINT_REMOVED', label: 'Endpoint Removed' },
                { id: 'FIELD_TYPE_CHANGED', label: 'Type Changed' }
              ].map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setChangeType(type.id as any)}
                  className={`p-3 rounded-xl text-xs font-medium border transition-all text-center cursor-pointer ${
                    changeType === type.id
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-indigo-300'
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          {changeType !== 'ENDPOINT_REMOVED' && (
            <div className="space-y-4">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                3. Field Proposal Details
              </label>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-600">
                  Target Response Field / Path
                </label>
                <input
                  type="text"
                  value={targetField}
                  onChange={(e) => setTargetField(e.target.value)}
                  placeholder="e.g. user.email or status"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono text-sm focus:outline-none focus:bg-white focus:border-indigo-500 placeholder:text-slate-400"
                />
              </div>

              {changeType === 'FIELD_RENAMED' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600">
                    New Field Name / Path
                  </label>
                  <input
                    type="text"
                    value={newField}
                    onChange={(e) => setNewField(e.target.value)}
                    placeholder="e.g. user.emailAddress"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono text-sm focus:outline-none focus:bg-white focus:border-indigo-500 placeholder:text-slate-400"
                  />
                </div>
              )}

              {changeType === 'FIELD_TYPE_CHANGED' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600">
                    New Field Type
                  </label>
                  <input
                    type="text"
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    placeholder="e.g. number or string"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono text-sm focus:outline-none focus:bg-white focus:border-indigo-500 placeholder:text-slate-400"
                  />
                </div>
              )}
            </div>
          )}

          {/* Live Simulation Preview */}
          {selectedApi && (
            <div className="p-3.5 rounded-xl bg-slate-900 text-slate-200 font-mono text-xs space-y-1 border border-slate-800">
              <div className="text-[10px] uppercase tracking-wider text-indigo-300">Simulation Preview</div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-emerald-400">{selectedApi.method}</span>
                <span className="text-white">{selectedApi.endpoint}</span>
                <ArrowRight className="w-3 h-3 text-slate-500" />
                <span className="text-amber-300">{changeType}</span>
                {changeType !== 'ENDPOINT_REMOVED' && targetField && (
                  <span className="text-cyan-300">({targetField})</span>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              isLoading ||
              !selectedApiId ||
              (changeType !== 'ENDPOINT_REMOVED' && !targetField.trim())
            }
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-indigo-500/20"
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                Traversing Graph &amp; Calculating Impact...
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Run Impact Analysis
              </>
            )}
          </button>
        </SurfaceCard>
      </form>
    </div>
  );
}
