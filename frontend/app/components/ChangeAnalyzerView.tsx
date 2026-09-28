'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  GitCommit,
  Play,
  AlertCircle,
  Sparkles,
  CheckCircle,
  FolderTree,
} from 'lucide-react';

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

// Builds a clean tree hierarchy from flat dot-paths
// e.g. ["user", "user.name", "user.email"]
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
      currentPath = currentPath
        ? `${currentPath}.${part}`
        : part;

      if (!nodeMap.has(currentPath)) {
        const isObj = sortedFields.some(
          f => f.startsWith(`${currentPath}.`)
        );

        const newNode: FieldTreeNode = {
          name: part,
          fullPath: currentPath,
          isObject: isObj,
          depth: i,
          isLastChild: false,
          children: [],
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
  initialSelectedApiId,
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

  /*
   * Tracks which initial API selection has already been consumed.
   *
   * This is important because page.tsx keeps passing the same
   * initialSelectedApiId after navigating from the Service Catalog.
   * We don't want that value to override the user's manual dropdown
   * selection every time the `apis` array changes.
   */
  const lastInitialApiIdRef = useRef<string | undefined>(undefined);

  /*
   * Suggest a renamed field based on the selected field.
   */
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

  /*
   * Initialize / synchronize API selection.
   *
   * IMPORTANT:
   * - initialSelectedApiId is applied only when it actually changes.
   * - If the user manually selects another API, we preserve that selection.
   * - If the selected API disappears from the list, we fall back to the first API.
   * - We do NOT reset the selection just because `apis` received a new array.
   */
  useEffect(() => {
    if (apis.length === 0) {
      setSelectedApiId('');
      setTargetField('');
      setNewField('');
      return;
    }

    const initialSelectionChanged =
      initialSelectedApiId !== lastInitialApiIdRef.current;

    if (initialSelectionChanged) {
      lastInitialApiIdRef.current = initialSelectedApiId;

      if (initialSelectedApiId) {
        const initialApi = apis.find(
          api => api.id === initialSelectedApiId
        );

        if (initialApi) {
          setSelectedApiId(initialApi.id);

          const firstField =
            initialApi.responseFields?.[0] ?? '';

          setTargetField(firstField);
          suggestNewField(firstField);

          return;
        }
      }
    }

    /*
     * Preserve the user's current API selection as long as
     * that API still exists.
     */
    const currentApi = selectedApiId
      ? apis.find(api => api.id === selectedApiId)
      : null;

    if (currentApi) {
      return;
    }

    /*
     * No valid current selection:
     * select the first available API.
     */
    const fallbackApi = apis[0];

    if (fallbackApi) {
      setSelectedApiId(fallbackApi.id);

      const firstField =
        fallbackApi.responseFields?.[0] ?? '';

      setTargetField(firstField);
      suggestNewField(firstField);
    }

    // Intentionally exclude selectedApiId and suggestNewField.
    // We only want this effect to react to API-list / initial-selection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apis, initialSelectedApiId]);

  /*
   * Derive the selected API strictly by ID.
   *
   * We intentionally do NOT match by endpoint because two APIs can
   * theoretically share the same endpoint with different HTTP methods.
   */
  const selectedApi = useMemo(() => {
    return (
      apis.find(api => api.id === selectedApiId) || null
    );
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

  /*
   * User manually selects an API from the dropdown.
   */
  const handleSelectApi = (newId: string) => {
    const api = apis.find(a => a.id === newId);

    if (!api) {
      setSelectedApiId('');
      setTargetField('');
      setNewField('');
      return;
    }

    setSelectedApiId(api.id);

    const firstField =
      api.responseFields?.[0] ?? '';

    setTargetField(firstField);
    suggestNewField(firstField);
  };

  /*
   * User selects a response field from the hierarchy.
   */
  const handleSelectTargetField = (fieldPath: string) => {
    setTargetField(fieldPath);
    suggestNewField(fieldPath);
  };

  /*
   * Submit impact analysis.
   */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedApiId) return;

    onAnalyze({
      projectId,
      apiId: selectedApiId,
      changeType,
      targetField:
        changeType !== 'ENDPOINT_REMOVED'
          ? targetField
          : undefined,
      newField:
        changeType === 'FIELD_RENAMED'
          ? newField
          : undefined,
      newType:
        changeType === 'FIELD_TYPE_CHANGED'
          ? newType
          : undefined,
    });
  };

  /*
   * Load the preset example.
   */
  const handlePresetExample = () => {
    const userApi =
      apis.find(
        a =>
          a.endpoint.includes('/user') ||
          a.endpoint.includes('/users')
      ) ||
      apis.find(
        a => (a.responseFields?.length ?? 0) > 0
      ) ||
      (apis.length > 0 ? apis[0] : null);

    if (userApi) {
      setSelectedApiId(userApi.id);
      setChangeType('FIELD_RENAMED');

      const target =
        userApi.responseFields?.find(
          (x: string) => x.includes('email')
        ) ||
        userApi.responseFields?.find(
          (x: string) => x.includes('name')
        ) ||
        userApi.responseFields?.[0] ||
        'user.email';

      setTargetField(target);
      suggestNewField(target);
    }
  };

  /*
   * Helper to render tree nodes recursively.
   */
  const renderTreeNode = (node: FieldTreeNode) => {
    const isSelected =
      targetField === node.fullPath;

    return (
      <div
        key={node.fullPath}
        className="space-y-1"
      >
        <div
          onClick={() =>
            handleSelectTargetField(node.fullPath)
          }
          className={`group flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all cursor-pointer ${
            isSelected
              ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200 font-bold shadow-sm'
              : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100 hover:bg-slate-900'
          }`}
          style={{
            marginLeft: `${node.depth * 18}px`,
          }}
        >
          {node.depth > 0 && (
            <span className="text-slate-600 font-mono shrink-0 select-none">
              {node.isLastChild ? '└──' : '├──'}
            </span>
          )}

          {node.isObject ? (
            <span
              className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
              title="Nested Object Node"
            />
          ) : (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isSelected
                  ? 'bg-indigo-400'
                  : 'bg-emerald-400'
              }`}
              title="Field Primitive"
            />
          )}

          <span className="truncate font-mono">
            {node.name}
          </span>

          {node.depth > 0 && (
            <span className="text-[10px] text-slate-500 font-mono ml-auto opacity-70 group-hover:opacity-100">
              ({node.fullPath})
            </span>
          )}

          {isSelected && (
            <CheckCircle className="w-3.5 h-3.5 text-indigo-400 ml-auto shrink-0" />
          )}
        </div>

        {node.children.length > 0 && (
          <div className="space-y-1">
            {node.children.map(child =>
              renderTreeNode(child)
            )}
          </div>
        )}
      </div>
    );
  };

  if (apis.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <GitCommit className="w-5 h-5 text-indigo-400" />
            API Change Analyzer
          </h2>

          <p className="text-xs sm:text-sm text-slate-400">
            Propose an API contract modification and run
            static graph traversal.
          </p>
        </div>

        <div className="rounded-xl bg-slate-900 border border-slate-800 p-12 flex flex-col items-center justify-center text-center space-y-3">
          <GitCommit className="w-8 h-8 text-slate-600" />

          <p className="text-slate-400 text-sm font-semibold">
            No APIs detected yet.
          </p>

          <p className="text-slate-500 text-xs">
            Scan a repository or connect a GitHub repository
            first to discover APIs.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <GitCommit className="w-5 h-5 text-indigo-400" />
          API Change Analyzer
        </h2>

        <p className="text-xs sm:text-sm text-slate-400">
          Propose an API contract modification and run static
          graph traversal to identify breaking field references.
        </p>
      </div>

      {/* Preset Example Banner */}
      <div className="rounded-xl bg-indigo-950/20 border border-indigo-500/30 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />

          <p className="text-xs text-indigo-200">
            <span className="font-bold">
              Quick Preset:
            </span>{' '}
            Load an example proposal (e.g.{' '}
            <code className="bg-indigo-900/50 px-1 py-0.5 rounded text-indigo-300">
              user.email → user.emailAddress
            </code>
            ) on a detected route.
          </p>
        </div>

        <button
          type="button"
          onClick={handlePresetExample}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-mono font-medium transition-colors shrink-0 cursor-pointer shadow"
        >
          Load Preset Example
        </button>
      </div>

      {/* Analyzer Form */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-6 shadow-xl">
        <form
          onSubmit={handleSubmit}
          className="space-y-6"
        >
          {/* Step 1: API Endpoint Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-mono font-semibold text-slate-300 uppercase tracking-wider">
              1 — Select Target API Endpoint ({apis.length}{' '}
              Available)
            </label>

            <select
              value={selectedApiId}
              onChange={e =>
                handleSelectApi(e.target.value)
              }
              className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {apis.map(api => {
                const serviceName =
                  api.serviceId?.split(':').pop() ||
                  api.serviceId ||
                  'service';

                const fields: string[] =
                  api.responseFields ?? [];

                const summary =
                  fields.length > 0
                    ? `${fields.length} field${
                        fields.length > 1 ? 's' : ''
                      }: ${fields
                        .slice(0, 3)
                        .join(', ')}${
                        fields.length > 3 ? '…' : ''
                      }`
                    : 'no fields detected';

                return (
                  <option
                    key={api.id}
                    value={api.id}
                  >
                    [{api.method}] {api.endpoint} —{' '}
                    {serviceName} ({summary})
                  </option>
                );
              })}
            </select>

            {/* Hierarchical Tree of Discovered Response Fields */}
            {selectedApi && (
              <div className="mt-3 p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-mono font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <FolderTree className="w-3.5 h-3.5 text-indigo-400" />

                    Discovered Response Field Hierarchy (
                    {responseFields.length} fields)
                  </p>

                  {targetField && (
                    <span className="text-[11px] font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 px-2 py-0.5 rounded">
                      Selected:{' '}
                      <strong className="text-white">
                        {targetField}
                      </strong>
                    </span>
                  )}
                </div>

                {hasFields ? (
                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/80 space-y-1.5 max-h-64 overflow-y-auto">
                    {fieldTree.map(node =>
                      renderTreeNode(node)
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 font-mono italic p-2">
                    No response fields auto-detected for
                    this route. Enter a field path manually
                    below.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Change Type */}
          <div className="space-y-2">
            <label className="block text-xs font-mono font-semibold text-slate-300 uppercase tracking-wider">
              2 — Proposed Change Type
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  id: 'FIELD_RENAMED',
                  label: 'Field Renamed',
                },
                {
                  id: 'FIELD_REMOVED',
                  label: 'Field Removed',
                },
                {
                  id: 'ENDPOINT_REMOVED',
                  label: 'Endpoint Removed',
                },
                {
                  id: 'FIELD_TYPE_CHANGED',
                  label: 'Type Changed',
                },
              ].map(type => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() =>
                    setChangeType(type.id as any)
                  }
                  className={`p-3 rounded-lg text-xs font-mono font-medium border transition-all text-center cursor-pointer ${
                    changeType === type.id
                      ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 shadow-sm'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Field Details */}
          {changeType !== 'ENDPOINT_REMOVED' && (
            <div className="space-y-4 pt-1">
              <label className="block text-xs font-mono font-semibold text-slate-300 uppercase tracking-wider">
                3 — Field Proposal Details
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-mono text-slate-400">
                    Target Response Field / Path
                  </label>

                  <input
                    type="text"
                    value={targetField}
                    onChange={e =>
                      setTargetField(e.target.value)
                    }
                    placeholder="e.g. user.email or user.name"
                    className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500 placeholder:text-slate-600"
                  />

                  {hasFields && (
                    <p className="text-[10px] text-slate-500 font-mono">
                      ↑ Click any node in the hierarchy tree
                      above to select it.
                    </p>
                  )}
                </div>

                {changeType === 'FIELD_RENAMED' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-mono text-slate-400">
                      New Field Name / Path
                    </label>

                    <input
                      type="text"
                      value={newField}
                      onChange={e =>
                        setNewField(e.target.value)
                      }
                      placeholder="e.g. user.emailAddress"
                      className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500 placeholder:text-slate-600"
                    />
                  </div>
                )}

                {changeType === 'FIELD_TYPE_CHANGED' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-mono text-slate-400">
                      New Field Type
                    </label>

                    <input
                      type="text"
                      value={newType}
                      onChange={e =>
                        setNewType(e.target.value)
                      }
                      placeholder="e.g. number or string"
                      className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500 placeholder:text-slate-600"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-3">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              isLoading ||
              !selectedApiId ||
              (changeType !== 'ENDPOINT_REMOVED' &&
                !targetField.trim())
            }
            className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-indigo-900/30 font-mono"
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                Traversing Graph & Calculating Impact…
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Run Impact Analysis
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}