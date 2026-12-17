'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Server,
  Globe,
  FileCode2,
  ArrowRight,
  Layers,
  Filter,
  Sparkles,
  Code2,
  Braces
} from 'lucide-react';
import { StaggerGrid, StaggerItem, SurfaceCard, EmptyState } from './MotionPrimitives';
import type { ServiceRecord, ApiEndpointRecord } from '../types/analyzer';

interface ServiceCatalogViewProps {
  services: ServiceRecord[];
  apis: ApiEndpointRecord[];
  onProposeChange: (apiId: string) => void;
}

const METHOD_STYLES: Record<string, string> = {
  GET: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  POST: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200/80',
  PATCH: 'bg-orange-50 text-orange-700 border-orange-200/80',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200/80'
};

export function ServiceCatalogView({
  services,
  apis,
  onProposeChange
}: ServiceCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('ALL');
  const [selectedMethod, setSelectedMethod] = useState<string>('ALL');

  const serviceMap = useMemo(() => {
    const map = new Map<string, ServiceRecord>();
    for (const svc of services) {
      map.set(svc.id, svc);
    }
    return map;
  }, [services]);

  const availableMethods = useMemo(() => {
    const set = new Set<string>();
    for (const api of apis) {
      if (api.method) set.add(api.method.toUpperCase());
    }
    return Array.from(set).sort();
  }, [apis]);

  const filteredApis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apis.filter((api) => {
      if (selectedServiceId !== 'ALL' && api.serviceId !== selectedServiceId) {
        return false;
      }
      if (selectedMethod !== 'ALL' && api.method.toUpperCase() !== selectedMethod) {
        return false;
      }
      if (!q) return true;

      const svcName = serviceMap.get(api.serviceId)?.name.toLowerCase() ?? '';
      const fieldsMatch = (api.responseFields ?? []).some((f) =>
        f.toLowerCase().includes(q)
      );
      return (
        api.endpoint.toLowerCase().includes(q) ||
        api.method.toLowerCase().includes(q) ||
        api.filePath.toLowerCase().includes(q) ||
        svcName.includes(q) ||
        fieldsMatch
      );
    });
  }, [apis, searchQuery, selectedServiceId, selectedMethod, serviceMap]);

  if (services.length === 0 && apis.length === 0) {
    return (
      <EmptyState
        icon={<Layers className="w-6 h-6" />}
        title="No Services or APIs Discovered Yet"
        description="Scan a repository or load the sample project to inspect discovered services, endpoints, and inferred response contracts."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Service &amp; API Contract Catalog
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Inspect discovered services, route handlers, and AST-inferred response schemas before simulating a breaking change.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-zinc-900/80 border border-slate-200/80 dark:border-white/10 shadow-xs text-xs font-medium text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 tabular-nums">
            <Server className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
            <span>{services.length}</span>
            <span className="text-slate-400 dark:text-zinc-500">Services</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-zinc-900/80 border border-slate-200/80 dark:border-white/10 shadow-xs text-xs font-medium text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 tabular-nums">
            <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>{apis.length}</span>
            <span className="text-slate-400 dark:text-zinc-500">Endpoints</span>
          </div>
        </div>
      </div>

      {/* Service Overview Pills */}
      {services.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedServiceId('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              selectedServiceId === 'ALL'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20'
                : 'bg-white/85 text-slate-600 border-slate-200/80 hover:border-indigo-300 hover:text-indigo-700'
            }`}
          >
            All Services ({apis.length})
          </button>
          {services.map((svc) => {
            const count = apis.filter((a) => a.serviceId === svc.id).length;
            const active = selectedServiceId === svc.id;
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => setSelectedServiceId(svc.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 tabular-nums ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20'
                    : 'bg-white/85 text-slate-600 border-slate-200/80 hover:border-indigo-300 hover:text-indigo-700'
                }`}
              >
                <Server className="w-3 h-3 opacity-80" />
                <span>{svc.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Method Filter Bar */}
      <SurfaceCard className="p-3.5">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search endpoints, response fields, file paths, or service names..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50/80 dark:bg-zinc-950/70 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:focus:ring-amber-400/25 focus:border-indigo-400 dark:focus:border-amber-400/50 transition-all"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-slate-400 flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5" />
              Method:
            </span>
            {['ALL', ...availableMethods].map((method) => {
              const active = selectedMethod === method;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setSelectedMethod(method)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all border ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {method}
                </button>
              );
            })}
          </div>
        </div>
      </SurfaceCard>

      {/* Endpoint Cards */}
      {filteredApis.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="No Matching Endpoints"
          description="Try clearing your search query or switching the service/HTTP method filter."
        />
      ) : (
        <StaggerGrid className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredApis.map((api) => {
            const service = serviceMap.get(api.serviceId);
            const methodKey = api.method.toUpperCase();
            const methodBadge =
              METHOD_STYLES[methodKey] ??
              'bg-slate-100 text-slate-700 border-slate-200';
            const fields = api.responseFields ?? [];

            return (
              <StaggerItem key={api.id}>
                <SurfaceCard className="p-5 h-full flex flex-col justify-between hover:border-indigo-300/80 hover:shadow-md transition-all group">
                  <div className="space-y-3.5">
                    {/* Top Row: Method + Endpoint + Action */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded-md border ${methodBadge}`}
                          >
                            {methodKey}
                          </span>
                          <code className="text-sm font-mono font-semibold text-slate-900 dark:text-white break-all">
                            {api.endpoint}
                          </code>
                        </div>

                        <div className="flex items-center gap-2 mt-2 text-xs text-slate-500 dark:text-zinc-400 flex-wrap">
                          {service && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-zinc-300 font-medium">
                              <Server className="w-3 h-3 text-indigo-500 dark:text-amber-400" />
                              {service.name}
                            </span>
                          )}
                          {api.framework && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/70 dark:bg-amber-500/15 text-indigo-700 dark:text-amber-200 font-medium">
                              <Code2 className="w-3 h-3" />
                              {api.framework}
                            </span>
                          )}
                          {api.contractSource && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50/80 text-cyan-700 font-medium">
                              <Sparkles className="w-3 h-3" />
                              {api.contractSource}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onProposeChange(api.id)}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border border-indigo-200/70 hover:border-indigo-600 text-xs font-semibold transition-all cursor-pointer"
                      >
                        <span>Analyze</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </div>

                    {/* Response Fields */}
                    <div className="pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                        <span className="flex items-center gap-1">
                          <Braces className="w-3.5 h-3.5 text-indigo-500" />
                          Response Fields
                        </span>
                        <span className="tabular-nums text-slate-500">
                          {fields.length} {fields.length === 1 ? 'field' : 'fields'}
                        </span>
                      </div>

                      {fields.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {fields.slice(0, 14).map((field) => (
                            <span
                              key={field}
                              className="px-2 py-0.5 rounded-md bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs font-mono text-slate-700 dark:text-zinc-200"
                            >
                              {field}
                            </span>
                          ))}
                          {fields.length > 14 && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                              +{fields.length - 14} more
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 dark:text-zinc-500 italic">
                          No explicit response fields inferred (dynamic or empty payload).
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Footer: File & Line */}
                  <div className="mt-4 pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                      <span className="font-mono truncate" title={api.filePath}>
                        {api.filePath}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 shrink-0 tabular-nums">
                      L{api.lineNumber}
                    </span>
                  </div>
                </SurfaceCard>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      )}
    </div>
  );
}
