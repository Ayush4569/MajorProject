'use client';

import React, { useState } from 'react';
import { Server, Code, Search, Layers, FileCode, Tag, GitCommit } from 'lucide-react';

interface ServiceCatalogViewProps {
  services: any[];
  apis: any[];
  onProposeChange?: (apiId: string) => void;
}

export function ServiceCatalogView({ services, apis, onProposeChange }: ServiceCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedService, setSelectedService] = useState<string>('ALL');

  const filteredAPIs = apis.filter(api => {
    const matchesSearch = 
      api.endpoint.toLowerCase().includes(searchQuery.toLowerCase()) ||
      api.method.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (api.responseFields && api.responseFields.some((f: string) => f.toLowerCase().includes(searchQuery.toLowerCase())));

    const matchesService = selectedService === 'ALL' || api.serviceId.endsWith(selectedService) || api.serviceId === selectedService;

    return matchesSearch && matchesService;
  });

  const getMethodBadgeClass = (method: string) => {
    switch (method.toUpperCase()) {
      case 'GET':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'POST':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30';
      case 'PUT':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      case 'DELETE':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
      default:
        return 'bg-slate-500/10 text-slate-400 border-slate-500/30';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <Server className="w-5 h-5 text-indigo-400" />
          Discovered Services & APIs
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Catalog of detected Node.js microservices, Express routes, and extracted response field schemas.
        </p>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-xl">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter APIs by endpoint, method, or field name (e.g. user.email)..."
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 text-sm font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Layers className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="ALL">All Services ({services.length})</option>
            {services.map(s => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {services.map(service => {
          const serviceApis = apis.filter(a => a.serviceId.endsWith(service.name) || a.serviceId === service.id);
          return (
            <div 
              key={service.id} 
              onClick={() => setSelectedService(selectedService === service.name ? 'ALL' : service.name)}
              className={`p-5 rounded-xl border transition-all cursor-pointer ${
                selectedService === service.name
                  ? 'bg-indigo-950/20 border-indigo-500/50 shadow-md shadow-indigo-950/50'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Server className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-100 text-sm">{service.name}</h3>
                    <span className="text-[10px] font-mono text-slate-500">EXPRESS ROUTER</span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-xs font-mono">
                  {serviceApis.length} APIs
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* APIs List */}
      <div className="space-y-4">
        <h3 className="text-sm font-mono text-slate-400 uppercase tracking-wider">
          ENDPOINTS ({filteredAPIs.length})
        </h3>

        {filteredAPIs.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-900 border border-slate-800 text-center text-slate-400 text-sm">
            No APIs match your filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredAPIs.map(api => {
              const serviceName = api.serviceId.split(':').pop() || api.serviceId;
              const fields = api.responseFields || [];
              return (
                <div key={api.id} className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3 shadow-lg">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border ${getMethodBadgeClass(api.method)}`}>
                        {api.method}
                      </span>
                      <span className="font-mono text-slate-100 font-semibold text-base sm:text-lg">
                        {api.endpoint}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                        <FileCode className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{serviceName}</span>
                        <span className="text-slate-600">•</span>
                        <span>Line {api.lineNumber}</span>
                      </div>

                      {onProposeChange && (
                        <button
                          onClick={() => onProposeChange(api.id)}
                          className="px-3 py-1 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 text-xs font-mono font-medium transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <GitCommit className="w-3.5 h-3.5" />
                          Propose Change
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Code snippet */}
                  {api.snippet && (
                    <div className="p-3 rounded-lg bg-slate-950 font-mono text-xs text-slate-300 border border-slate-800/80 overflow-x-auto">
                      <code>{api.snippet}</code>
                    </div>
                  )}

                  {/* Discovered Response Fields Badges */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-mono text-slate-500 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-slate-400" /> Discovered Response Fields ({fields.length}):
                    </span>
                    {fields.length > 0 ? (
                      fields.map((field: string) => (
                        <span 
                          key={field} 
                          className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-mono"
                        >
                          {field}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs font-mono text-slate-500 italic">none detected</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
