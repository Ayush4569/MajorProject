'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  FolderSearch,
  Server,
  GitCommit,
  ShieldAlert,
  Terminal,
  Github,
  Layers,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Sparkles
} from 'lucide-react';

export type TabType = 'dashboard' | 'scanner' | 'catalog' | 'analyzer' | 'report';

interface NavbarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  activeProjectName?: string;
  architectureType?: string;
  hasActiveReport?: boolean;
  onOpenGitHubModal?: () => void;
  onLoadSample?: () => void;
  isLoading?: boolean;
}

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: TabType; label: string; icon: React.ComponentType<{ className?: string }>; badge?: boolean }>;
}> = [
  {
    title: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }]
  },
  {
    title: 'Discovery',
    items: [
      { id: 'scanner', label: 'Repo Scanner', icon: FolderSearch },
      { id: 'catalog', label: 'Service Catalog', icon: Server }
    ]
  },
  {
    title: 'Impact Engine',
    items: [
      { id: 'analyzer', label: 'Change Analyzer', icon: GitCommit },
      { id: 'report', label: 'Impact Report', icon: ShieldAlert, badge: true }
    ]
  }
];

const TAB_TITLES: Record<TabType, { title: string; subtitle: string }> = {
  dashboard: { title: 'Workspace Overview', subtitle: 'Architecture telemetry & quick actions' },
  scanner: { title: 'Repository Scanner', subtitle: 'Local filesystem & GitHub AST ingestion' },
  catalog: { title: 'Service & API Catalog', subtitle: 'Discovered endpoints & inferred schemas' },
  analyzer: { title: 'API Change Analyzer', subtitle: 'Field-level contract change simulation' },
  report: { title: 'Impact Report', subtitle: 'Direct, indirect & uncertain consumer evidence' }
};

export function SidebarNav({
  activeTab,
  setActiveTab,
  activeProjectName,
  architectureType,
  hasActiveReport,
  onOpenGitHubModal,
  isCollapsed,
  setIsCollapsed,
  mobileOpen,
  setMobileOpen
}: NavbarProps & {
  isCollapsed: boolean;
  setIsCollapsed: (v: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}) {
  const renderSidebarBody = (compact: boolean) => (
    <div className="flex flex-col h-full bg-[#0b1120] text-slate-200 border-r border-slate-800/80 select-none">
      {/* Brand Header */}
      <div className={`h-15 flex items-center border-b border-slate-800/80 px-3.5 ${compact ? 'justify-center' : 'justify-between'}`}>
        <button
          type="button"
          onClick={() => {
            setActiveTab('dashboard');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 cursor-pointer group min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 via-violet-600 to-cyan-500 flex items-center justify-center text-white shadow-md shadow-indigo-950/60 shrink-0">
            <Terminal className="w-4 h-4" />
          </div>
          {!compact && (
            <div className="text-left min-w-0">
              <div className="font-semibold text-white text-sm tracking-tight truncate">
                ImpactLens
              </div>
              <div className="text-[10px] font-mono text-indigo-300/80 truncate">
                AST Contract Engine
              </div>
            </div>
          )}
        </button>

        {!compact && (
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            title="Collapse sidebar"
            className="hidden lg:flex p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {compact && (
        <div className="hidden lg:flex justify-center pt-3">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            title="Expand sidebar"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            {!compact && (
              <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {group.title}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileOpen(false);
                  }}
                  title={compact ? item.label : undefined}
                  className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    compact ? 'justify-center' : ''
                  } ${isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'}`}
                >
                  {isActive && (
                    <motion.div
                      layoutId={compact ? 'sidebarActivePillCompact' : 'sidebarActivePill'}
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-600/90 to-violet-600/80 shadow-md shadow-indigo-950/50 border border-indigo-400/20"
                    />
                  )}
                  <Icon className={`w-4 h-4 relative z-10 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  {!compact && <span className="relative z-10 truncate">{item.label}</span>}
                  {item.badge && hasActiveReport && !isActive && (
                    <span className="relative z-10 ml-auto w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Workspace Card */}
      <div className="p-3 border-t border-slate-800/80 space-y-2.5">
        {!compact && activeProjectName && (
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Active Repo
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
            </div>
            <div className="text-xs font-semibold text-white truncate">{activeProjectName}</div>
            {architectureType && (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/20 text-[10px] font-mono text-indigo-300">
                <Layers className="w-2.5 h-2.5" />
                {architectureType}
              </div>
            )}
          </div>
        )}

        {onOpenGitHubModal && (
          <button
            type="button"
            onClick={() => {
              onOpenGitHubModal();
              setMobileOpen(false);
            }}
            title={compact ? 'Connect GitHub' : undefined}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-medium transition-colors cursor-pointer ${
              compact ? 'justify-center px-2' : ''
            }`}
          >
            <Github className="w-4 h-4 text-indigo-400 shrink-0" />
            {!compact && <span>Connect GitHub</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          isCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarBody(isCollapsed)}</div>
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative w-64 max-w-[80vw] h-full z-10 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="absolute top-3.5 right-3 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 z-20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {renderSidebarBody(false)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export function TopCommandBar({
  activeTab,
  activeProjectName,
  architectureType,
  onOpenMobileMenu,
  onOpenGitHubModal,
  onLoadSample,
  isLoading
}: {
  activeTab: TabType;
  activeProjectName?: string;
  architectureType?: string;
  onOpenMobileMenu: () => void;
  onOpenGitHubModal?: () => void;
  onLoadSample?: () => void;
  isLoading?: boolean;
}) {
  const meta = TAB_TITLES[activeTab];

  return (
    <header className="sticky top-0 z-30 h-15 border-b border-slate-200/80 bg-white/75 backdrop-blur-xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {meta.title}
            </h2>
            {architectureType && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0">
                {architectureType}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 hidden sm:block truncate">{meta.subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {activeProjectName && (
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100/80 border border-slate-200/80 text-xs font-mono text-slate-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="max-w-[140px] truncate">{activeProjectName}</span>
          </div>
        )}

        {onLoadSample && (
          <button
            type="button"
            onClick={onLoadSample}
            disabled={isLoading}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>{isLoading ? 'Scanning...' : 'Sample Repo'}</span>
          </button>
        )}

        {onOpenGitHubModal && (
          <button
            type="button"
            onClick={onOpenGitHubModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-medium shadow-xs shadow-indigo-500/20 transition-all cursor-pointer"
          >
            <Github className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">GitHub</span>
          </button>
        )}
      </div>
    </header>
  );
}
