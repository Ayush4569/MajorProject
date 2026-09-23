'use client';

import React from 'react';
import { 
  LayoutDashboard, 
  FolderSearch, 
  Server, 
  Network, 
  GitCommit, 
  ShieldAlert,
  Terminal
} from 'lucide-react';

export type TabType = 'dashboard' | 'scanner' | 'catalog' | 'graph' | 'analyzer' | 'report';

interface NavbarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  activeProjectName?: string;
  hasActiveReport?: boolean;
}

export function Navbar({ activeTab, setActiveTab, activeProjectName, hasActiveReport }: NavbarProps) {
  const tabs = [
    { id: 'dashboard' as TabType, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'scanner' as TabType, label: 'Repo Scanner', icon: FolderSearch },
    { id: 'catalog' as TabType, label: 'Service Catalog', icon: Server },
    { id: 'graph' as TabType, label: 'Architecture Graph', icon: Network },
    { id: 'analyzer' as TabType, label: 'API Change Analyzer', icon: GitCommit },
    { id: 'report' as TabType, label: 'Impact Report', icon: ShieldAlert, highlight: hasActiveReport }
  ];

  return (
    <header className="border-b border-slate-800 bg-slate-950 text-slate-100 sticky top-0 z-50 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
            <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-900/40">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-100 text-base tracking-tight flex items-center gap-2">
                API Impact Analyzer
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 font-mono border border-indigo-500/30">MVP</span>
              </div>
              <p className="text-xs text-slate-400 font-mono">AST static analysis & dependency graph</p>
            </div>
          </div>

          {/* Active project badge */}
          {activeProjectName && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Project: <span className="text-indigo-400 font-semibold">{activeProjectName}</span>
            </div>
          )}

          {/* Nav Tabs */}
          <nav className="flex items-center space-x-1 sm:space-x-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-md text-xs sm:text-sm font-medium transition-all duration-150 relative ${
                    isActive
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                  <span className="hidden sm:inline">{tab.label}</span>
                  {tab.highlight && !isActive && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
