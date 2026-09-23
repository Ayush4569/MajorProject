'use client';

import React, { useState } from 'react';
import { GitCommit, Play, AlertCircle, Sparkles } from 'lucide-react';

interface ChangeAnalyzerViewProps {
  projectId: string;
  apis: any[];
  onAnalyze: (payload: {
    projectId: string;
    apiId: string;
    changeType: 'FIELD_RENAMED' | 'FIELD_REMOVED' | 'ENDPOINT_REMOVED' | 'FIELD_TYPE_CHANGED';
    targetField?: string;
    newField?: string;
    newType?: string;
  }) => void;
  isLoading: boolean;
  error?: string | null;
}

export function ChangeAnalyzerView({ projectId, apis, onAnalyze, isLoading, error }: ChangeAnalyzerViewProps) {
  const [selectedApiId, setSelectedApiId] = useState<string>(apis.length > 0 ? apis[0].id : '');
  const [changeType, setChangeType] = useState<'FIELD_RENAMED' | 'FIELD_REMOVED' | 'ENDPOINT_REMOVED' | 'FIELD_TYPE_CHANGED'>('FIELD_RENAMED');
  const [targetField, setTargetField] = useState<string>('status');
  const [newField, setNewField] = useState<string>('state');
  const [newType, setNewType] = useState<string>('string');

  const selectedApi = apis.find(a => a.id === selectedApiId);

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
    const paymentApi = apis.find(a => a.endpoint.includes('/payments') && a.method === 'GET') || (apis.length > 0 ? apis[0] : null);
    if (paymentApi) {
      setSelectedApiId(paymentApi.id);
      setChangeType('FIELD_RENAMED');
      setTargetField('status');
      setNewField('state');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <GitCommit className="w-5 h-5 text-indigo-400" />
          API Change Analyzer
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Propose an API contract modification and run static graph traversal to identify breaking field references across microservices.
        </p>
      </div>

      {/* Preset Example Banner */}
      <div className="rounded-xl bg-indigo-950/20 border border-indigo-500/30 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
          <p className="text-xs text-indigo-200">
            <span className="font-bold">Prompt Example Preset:</span> Propose renaming field <code className="bg-indigo-900/60 px-1.5 py-0.5 rounded text-indigo-300 font-mono">status → state</code> on Payment Service <code className="bg-indigo-900/60 px-1.5 py-0.5 rounded text-indigo-300 font-mono">GET /payments/:id</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePresetExample}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-mono font-medium transition-colors shrink-0 cursor-pointer shadow"
        >
          Load Prompt Example
        </button>
      </div>

      {/* Analyzer Form */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-6 shadow-xl">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* API Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-mono text-slate-300">SELECT TARGET API ENDPOINT</label>
            <select
              value={selectedApiId}
              onChange={(e) => {
                setSelectedApiId(e.target.value);
                const api = apis.find(a => a.id === e.target.value);
                if (api && api.responseFields.length > 0) {
                  setTargetField(api.responseFields[0]);
                }
              }}
              className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {apis.map(api => {
                const serviceName = api.serviceId.split(':').pop() || api.serviceId;
                return (
                  <option key={api.id} value={api.id}>
                    [{serviceName}] {api.method} {api.endpoint} (Fields: {api.responseFields.join(', ')})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Change Type Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-mono text-slate-300">PROPOSED CHANGE TYPE</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'FIELD_RENAMED', label: 'Field Renamed' },
                { id: 'FIELD_REMOVED', label: 'Field Removed' },
                { id: 'ENDPOINT_REMOVED', label: 'Endpoint Removed' },
                { id: 'FIELD_TYPE_CHANGED', label: 'Field Type Changed' }
              ].map(type => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setChangeType(type.id as any)}
                  className={`p-3 rounded-lg text-xs font-mono font-medium border transition-all text-center cursor-pointer ${
                    changeType === type.id
                      ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 shadow-sm'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          {/* Field Details Inputs */}
          {changeType !== 'ENDPOINT_REMOVED' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <label className="block text-xs font-mono text-slate-300">TARGET RESPONSE FIELD</label>
                <select
                  value={targetField}
                  onChange={(e) => setTargetField(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  {selectedApi && selectedApi.responseFields ? (
                    selectedApi.responseFields.map((f: string) => (
                      <option key={f} value={f}>{f}</option>
                    ))
                  ) : (
                    <option value="status">status</option>
                  )}
                </select>
              </div>

              {changeType === 'FIELD_RENAMED' && (
                <div className="space-y-2">
                  <label className="block text-xs font-mono text-slate-300">NEW FIELD NAME</label>
                  <input
                    type="text"
                    value={newField}
                    onChange={(e) => setNewField(e.target.value)}
                    placeholder="e.g. state"
                    className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              {changeType === 'FIELD_TYPE_CHANGED' && (
                <div className="space-y-2">
                  <label className="block text-xs font-mono text-slate-300">NEW FIELD TYPE</label>
                  <input
                    type="text"
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    placeholder="e.g. enum PaymentState"
                    className="w-full px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}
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
            disabled={isLoading || !selectedApiId}
            className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-indigo-900/30 font-mono"
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></span>
                Traversing Graph & Calculating Impact...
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
