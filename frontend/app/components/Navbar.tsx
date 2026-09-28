'use client';

import React from 'react';
import { 
  LayoutDashboard, 
  FolderSearch, 
  Server, 
  Network, 
  GitCommit, 
  ShieldAlert,
  Terminal,
  Github,
  Layers
} from 'lucide-react';

export type TabType = 'dashboard' | 'scanner' | 'catalog' | 'graph' | 'analyzer' | 'report';

interface NavbarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  activeProjectName?: string;
  architectureType?: string;
  hasActiveReport?: boolean;
  onOpenGitHubModal?: () => void;
}

export function Navbar({
  activeTab,
  setActiveTab,
  activeProjectName,
  architectureType,
  hasActiveReport,
  onOpenGitHubModal
}: NavbarProps) {
  const tabs = [
    { id: 'dashboard' as TabType, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'scanner' as TabType, label: 'Scanner', icon: FolderSearch },
    { id: 'catalog' as TabType, label: 'Services', icon: Server },
    { id: 'graph' as TabType, label: 'Graph', icon: Network },
    { id: 'analyzer' as TabType, label: 'Analyzer', icon: GitCommit },
    { id: 'report' as TabType, label: 'Report', icon: ShieldAlert, highlight: hasActiveReport }
  ];

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl sticky top-0 z-50 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Brand Logo & Title */}
          <div className="flex items-center gap-3 cursor-pointer shrink-0" onClick={() => setActiveTab('dashboard')}>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-100 text-sm sm:text-base tracking-tight flex items-center gap-2">
                API Impact Analyzer
                {architectureType && (
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono border flex items-center gap-1 ${
                    architectureType === 'MONOLITH' 
                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/20' 
                      : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20'
                  }`}>
                    <Layers className="w-3 h-3" /> {architectureType}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-mono hidden sm:block">AST Static Analysis & GitHub Pipeline</p>
            </div>
          </div>

          {/* Center: Segmented Control Navigation Pill Bar */}
          <nav className="flex items-center bg-slate-900/90 border border-slate-800/90 rounded-xl p-1 shadow-inner">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 relative cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/40 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="hidden md:inline">{tab.label}</span>
                  {tab.highlight && !isActive && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Actions: Active Project & GitHub */}
          <div className="flex items-center gap-2 shrink-0">
            {activeProjectName && (
              <div className="hidden xl:flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="text-slate-400">Project:</span>
                <span className="text-indigo-300 font-semibold max-w-[140px] truncate">{activeProjectName}</span>
              </div>
            )}

            {onOpenGitHubModal && (
              <button
                onClick={onOpenGitHubModal}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-indigo-500/50 text-slate-300 hover:text-white text-xs font-mono transition-all cursor-pointer shadow-sm hover:shadow-indigo-950/50"
              >
                <Github className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">GitHub</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
