'use client';

import React, { useState } from 'react';
import { Server, Search, FileCode, Tag, GitCommit, Layers } from 'lucide-react';
import { StaggerGrid, StaggerItem, SurfaceCard } from './MotionPrimitives';

interface ServiceCatalogViewProps {
  services: any[];
  apis: any[];
  onProposeChange?: (apiId: string) => void;
}

export function ServiceCatalogView({ services, apis, onProposeChange }: ServiceCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedService, setSelectedService] = useState<string>('ALL');

  const filteredAPIs = apis.filter((api) => {
    const matchesSearch =
      api.endpoint.toLowerCase().includes(searchQuery.toLowerCase()) ||
      api.method.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (api.responseFields &&
        api.responseFields.some((f: string) => f.toLowerCase().includes(searchQuery.toLowerCase())));

    const matchesService =
      selectedService === 'ALL' || api.serviceId.endsWith(selectedService) || api.serviceId === selectedService;

    return matchesSearch && matchesService;
  });

  const getMethodAccent = (method: string) => {
    switch (method.toUpperCase()) {
      case 'GET':
        return {
          badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          bar: 'bg-emerald-500'
        };
      case 'POST':
        return {
          badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
          bar: 'bg-indigo-500'
        };
      case 'PUT':
      case 'PATCH':
        return {
          badge: 'bg-amber-50 text-amber-700 border-amber-200',
          bar: 'bg-amber-500'
        };
      case 'DELETE':
        return {
          badge: 'bg-rose-50 text-rose-700 border-rose-200',
          bar: 'bg-rose-500'
        };
      default:
        return {
          badge: 'bg-slate-100 text-slate-700 border-slate-200',
          bar: 'bg-slate-400'
        };
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Services Filter Panel */}
      <SurfaceCard className="lg:col-span-4 p-5 space-y-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h1 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600" />
            Services &amp; Modules
          </h1>
          <span className="text-xs font-mono text-slate-500">{services.length} total</span>
        </div>

        <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-0.5">
          <button
            type="button"
            onClick={() => setSelectedService('ALL')}
            className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
              selectedService === 'ALL'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent shadow-sm'
                : 'bg-slate-50/80 border-slate-200/80 text-slate-700 hover:bg-slate-100/70'
            }`}
          >
            <span className="text-xs font-semibold">All Services</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                selectedService === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {apis.length} APIs
            </span>
          </button>

          {services.map((service) => {
            const serviceApis = apis.filter(
              (a) => a.serviceId.endsWith(service.name) || a.serviceId === service.id
            );
            const isSelected = selectedService === service.name;
            return (
              <button
                key={service.id}
                type="button"
                onClick={() => setSelectedService(isSelected ? 'ALL' : service.name)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent shadow-sm'
                    : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/30 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Server className={`w-4 h-4 shrink-0 ${isSelected ? 'text-indigo-100' : 'text-indigo-600'}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{service.name}</div>
                    <div
                      className={`text-[10px] font-mono uppercase ${
                        isSelected ? 'text-indigo-100' : 'text-slate-400'
                      }`}
                    >
                      {service.role || service.type || 'service'}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono shrink-0 ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {serviceApis.length}
                </span>
              </button>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Right Column: Endpoint Explorer */}
      <div className="lg:col-span-8 space-y-4">
        <SurfaceCard className="p-3.5 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter endpoints by path, HTTP method, or response field (e.g. user.email)..."
            className="w-full bg-transparent text-slate-900 placeholder-slate-400 text-xs sm:text-sm font-mono focus:outline-none"
          />
          <span className="text-xs font-mono text-slate-500 shrink-0 px-2">
            {filteredAPIs.length} shown
          </span>
        </SurfaceCard>

        {filteredAPIs.length === 0 ? (
          <SurfaceCard className="p-10 text-center text-slate-500 text-sm">
            No APIs match your filter criteria.
          </SurfaceCard>
        ) : (
          <StaggerGrid className="space-y-3.5">
            {filteredAPIs.map((api) => {
              const serviceName = api.serviceId.split(':').pop() || api.serviceId;
              const fields = api.responseFields || [];
              const accent = getMethodAccent(api.method);

              return (
                <StaggerItem key={api.id}>
                  <SurfaceCard hover className="p-5 relative overflow-hidden space-y-3">
                    <div className={`absolute left-0 top-0 bottom-0 w-1 ${accent.bar}`} />

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pl-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-mono font-semibold border shrink-0 ${accent.badge}`}
                        >
                          {api.method}
                        </span>
                        <span className="font-mono text-slate-900 font-semibold text-sm sm:text-base truncate">
                          {api.endpoint}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500">
                          <FileCode className="w-3.5 h-3.5 text-slate-400" />
                          <span>{serviceName}</span>
                          <span>•</span>
                          <span>L{api.lineNumber}</span>
                        </div>

                        {onProposeChange && (
                          <button
                            type="button"
                            onClick={() => onProposeChange(api.id)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 hover:border-indigo-600 text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <GitCommit className="w-3.5 h-3.5" />
                            Propose Change
                          </button>
                        )}
                      </div>
                    </div>

                    {api.snippet && (
                      <div className="ml-2 p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto border border-slate-800">
                        <code>{api.snippet}</code>
                      </div>
                    )}

                    <div className="ml-2 flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-xs text-slate-500 flex items-center gap-1 mr-1">
                        <Tag className="w-3 h-3 text-indigo-500" />
                        Fields ({fields.length}):
                      </span>
                      {fields.length > 0 ? (
                        fields.map((field: string) => (
                          <span
                            key={field}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono"
                          >
                            {field}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs font-mono text-slate-400 italic">none detected</span>
                      )}
                    </div>
                  </SurfaceCard>
                </StaggerItem>
              );
            })}
          </StaggerGrid>
        )}
      </div>
    </div>
  );
}
