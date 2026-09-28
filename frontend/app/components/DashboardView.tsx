'use client';

import React from 'react';
import { 
  Server, 
  Code, 
  Network, 
  ShieldCheck, 
  ArrowRight, 
  FolderSearch, 
  GitCommit
} from 'lucide-react';
import { TabType } from './Navbar';

interface DashboardViewProps {
  project: any;
  onNavigate: (tab: TabType) => void;
  onLoadSample: () => void;
  isLoading: boolean;
}

export function DashboardView({ project, onNavigate, onLoadSample, isLoading }: DashboardViewProps) {
  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="rounded-xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-mono">
              <ShieldCheck className="w-3.5 h-3.5" /> Static AST Analysis Engine
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-100 tracking-tight">
              API Change Impact Analyzer
            </h1>
            <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
              Scan Node.js / TypeScript codebases, discover microservices and Express/Fastify routes, extract property-level field usages, and simulate breaking API changes using AST graph traversal.
            </p>
          </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={onLoadSample}
                disabled={isLoading}
                className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm flex items-center gap-2 transition-all shadow-md shadow-indigo-900/30 cursor-pointer"
              >
                {isLoading ? 'Scanning Repository...' : 'Load Sample Payment Repo'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => onNavigate('scanner')}
                className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm flex items-center gap-2 transition-all cursor-pointer"
              >
                <FolderSearch className="w-4 h-4 text-indigo-400" />
                Scan Repo / GitHub
              </button>
            </div>
          </div>
        </div>


      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg bg-slate-900 border border-slate-800 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">SERVICES</span>
            <Server className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-3xl font-bold text-slate-100 font-mono">
            {project ? project.servicesCount : 0}
          </div>
          <p className="text-xs text-slate-500">Detected microservices & modules</p>
        </div>

        <div className="rounded-lg bg-slate-900 border border-slate-800 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">DISCOVERED APIS</span>
            <Code className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold text-slate-100 font-mono">
            {project ? project.apisCount : 0}
          </div>
          <p className="text-xs text-slate-500">Express & Fastify routes</p>
        </div>

        <div className="rounded-lg bg-slate-900 border border-slate-800 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">CODE REFERENCES</span>
            <Network className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-bold text-slate-100 font-mono">
            {project ? project.referencesCount : 0}
          </div>
          <p className="text-xs text-slate-500">Field access & fetch/axios calls</p>
        </div>

        <div className="rounded-lg bg-slate-900 border border-slate-800 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">SYSTEM STATUS</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
          </div>
          <div className="text-lg font-bold text-slate-100 font-mono mt-1">
            {project ? 'Active Project Loaded' : 'Ready to Scan'}
          </div>
          <p className="text-xs text-slate-500">PostgreSQL + Drizzle active</p>
        </div>
      </div>

      {/* Core Pipeline Card */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
          <Network className="w-4 h-4 text-indigo-400" />
          Core Analyzer Pipeline
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-2">
          {[
            { step: '1', title: 'Repo Scanner', desc: 'Find TS/JS microservices' },
            { step: '2', title: 'AST Analysis', desc: 'Detect routes & field usages' },
            { step: '3', title: 'Graph Builder', desc: 'Service, API & Field nodes' },
            { step: '4', title: 'Change Proposer', desc: 'Simulate API contract edits' },
            { step: '5', title: 'Impact Report', desc: 'BFS/DFS evidence propagation' }
          ].map((item, idx) => (
            <div key={idx} className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 relative space-y-1">
              <div className="w-6 h-6 rounded-full bg-indigo-600/30 text-indigo-400 text-xs font-mono flex items-center justify-center font-bold">
                {item.step}
              </div>
              <div className="font-semibold text-sm text-slate-200">{item.title}</div>
              <p className="text-xs text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div 
          onClick={() => onNavigate('catalog')}
          className="p-5 rounded-xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 transition-all cursor-pointer group space-y-3"
        >
          <div className="flex items-center justify-between">
            <Server className="w-5 h-5 text-indigo-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-sm">Service Catalog</h3>
            <p className="text-xs text-slate-400 mt-1">Explore all detected microservices, endpoints, and response schemas.</p>
          </div>
        </div>

        <div 
          onClick={() => onNavigate('graph')}
          className="p-5 rounded-xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 transition-all cursor-pointer group space-y-3"
        >
          <div className="flex items-center justify-between">
            <Network className="w-5 h-5 text-emerald-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all" />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-sm">Architecture Graph</h3>
            <p className="text-xs text-slate-400 mt-1">View interactive multi-tier graph connecting Services, APIs, and Files.</p>
          </div>
        </div>

        <div 
          onClick={() => onNavigate('analyzer')}
          className="p-5 rounded-xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 transition-all cursor-pointer group space-y-3"
        >
          <div className="flex items-center justify-between">
            <GitCommit className="w-5 h-5 text-amber-400 group-hover:scale-110 transition-transform" />
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 group-hover:translate-x-1 transition-all" />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-sm">API Change Analyzer</h3>
            <p className="text-xs text-slate-400 mt-1">Select an API field, propose a rename or deletion, and run impact traversal.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
