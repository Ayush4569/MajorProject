'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  FolderSearch,
  Server,
  GitCommit,
  ShieldAlert,
  Search,
  Github,
  Menu,
  X,
  ArrowUpRight,
  Layers,
  Command,
  FolderGit2,
  Sun,
  Moon
} from 'lucide-react';
import type { ProjectRecord, ApiEndpointRecord } from '../types/analyzer';

export type TabType = 'dashboard' | 'scanner' | 'catalog' | 'analyzer' | 'report';

interface TopNavbarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  hasProject: boolean;
  projectName?: string;
  apisCount: number;
  hasReport: boolean;
  onOpenGitHub: () => void;
  savedProjects: ProjectRecord[];
  apis: ApiEndpointRecord[];
  onSelectSavedProject: (projectId: string) => void;
  onSelectApiForAnalysis: (apiId: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
  { id: 'scanner', label: 'Repositories', icon: <FolderSearch className="w-3.5 h-3.5" /> },
  { id: 'catalog', label: 'Services', icon: <Server className="w-3.5 h-3.5" /> },
  { id: 'analyzer', label: 'Analyzer', icon: <GitCommit className="w-3.5 h-3.5" /> },
  { id: 'report', label: 'Report', icon: <ShieldAlert className="w-3.5 h-3.5" /> }
];

export function TopNavbar({
  activeTab,
  setActiveTab,
  hasProject,
  projectName,
  apisCount,
  hasReport,
  onOpenGitHub,
  savedProjects,
  apis,
  onSelectSavedProject,
  onSelectApiForAnalysis,
  theme,
  onToggleTheme
}: TopNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedProjects.slice(0, 5);
    return savedProjects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q)
    );
  }, [savedProjects, query]);

  const filteredApis = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apis.slice(0, 6);
    return apis
      .filter(
        (a) =>
          a.endpoint.toLowerCase().includes(q) ||
          a.method.toLowerCase().includes(q) ||
          a.filePath.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [apis, query]);

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-[#09090b]/80 backdrop-blur-xl transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2.5 group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-slate-900 via-indigo-900 to-indigo-600 dark:from-amber-500 dark:via-amber-600 dark:to-orange-600 flex items-center justify-center shadow-sm shadow-indigo-500/20 dark:shadow-amber-500/20 group-hover:scale-105 transition-transform">
                <Layers className="w-4 h-4 text-white dark:text-zinc-950" />
              </div>
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                ImpactLens
              </span>
            </button>

            {hasProject && projectName && (
              <div className="hidden xl:flex items-center gap-1.5 pl-3 border-l border-slate-200/80 dark:border-white/10 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-xs font-medium text-slate-600 dark:text-zinc-400 truncate max-w-[150px]">
                  {projectName}
                </span>
              </div>
            )}
          </div>

          {/* Center: Floating Minimal Navigation */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full bg-slate-100/75 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="top-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-white dark:bg-white/12 shadow-xs border border-slate-200/80 dark:border-white/15"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {item.icon}
                    <span>{item.label}</span>
                    {item.id === 'catalog' && apisCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-indigo-50 dark:bg-amber-500/15 text-indigo-700 dark:text-amber-300 text-[10px] font-mono tabular-nums">
                        {apisCount}
                      </span>
                    )}
                    {item.id === 'report' && hasReport && (
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right: Search ⌘K + GitHub + Primary CTA + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPaletteOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
              <span>Search</span>
              <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 text-[10px] font-mono font-semibold text-slate-500 dark:text-zinc-400">
                <Command className="w-2.5 h-2.5" />K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenGitHub}
              title="Connect GitHub Repository"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 border border-slate-200/90 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors shadow-2xs cursor-pointer"
            >
              <Github className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">GitHub</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab(hasProject ? 'analyzer' : 'scanner')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold transition-all shadow-sm cursor-pointer"
            >
              <span>{hasProject ? 'Analyze' : 'Scan Repo'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-white/5 text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden border-t border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl px-4 py-3 space-y-1.5 overflow-hidden"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-amber-500/15 text-indigo-700 dark:text-amber-300 border border-indigo-200/70 dark:border-amber-400/25'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {item.icon}
                      {item.label}
                    </span>
                    {item.id === 'catalog' && apisCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-amber-500/20 text-indigo-700 dark:text-amber-300 text-[10px] font-mono tabular-nums">
                        {apisCount}
                      </span>
                    )}
                  </button>
                );
              })}
              <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenGitHub();
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center justify-center gap-1.5"
                >
                  <Github className="w-3.5 h-3.5" />
                  Connect GitHub
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Command Palette (⌘K) */}
      <AnimatePresence>
        {paletteOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPaletteOpen(false)}
            className="fixed inset-0 z-50 bg-slate-950/45 dark:bg-black/70 backdrop-blur-xs flex items-start justify-center pt-[14vh] px-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -8 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-white/10">
                <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Jump to view, saved repository, or API endpoint..."
                  className="w-full text-sm bg-transparent text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPaletteOpen(false)}
                  className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/15"
                >
                  ESC
                </button>
              </div>

              <div className="max-h-[380px] overflow-y-auto p-2.5 space-y-4">
                {/* Views */}
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Navigation
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mt-1">
                    {NAV_ITEMS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setPaletteOpen(false);
                        }}
                        className="px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-indigo-50 dark:hover:bg-amber-500/15 hover:text-indigo-700 dark:hover:text-amber-300 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Saved Projects */}
                {filteredProjects.length > 0 && (
                  <div>
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      Saved Repositories
                    </div>
                    <div className="space-y-1 mt-1">
                      {filteredProjects.map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => {
                            onSelectSavedProject(proj.id);
                            setPaletteOpen(false);
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-white/5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FolderGit2 className="w-3.5 h-3.5 text-indigo-500 dark:text-amber-400 shrink-0" />
                            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 truncate">
                              {proj.name}
                            </span>
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 shrink-0 tabular-nums">
                            {proj.apisCount ?? 0} APIs
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Discovered APIs */}
                {filteredApis.length > 0 && (
                  <div>
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      Analyze Endpoint
                    </div>
                    <div className="space-y-1 mt-1">
                      {filteredApis.map((api) => (
                        <button
                          key={api.id}
                          type="button"
                          onClick={() => {
                            onSelectApiForAnalysis(api.id);
                            setPaletteOpen(false);
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left hover:bg-indigo-50/70 dark:hover:bg-amber-500/10 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-mono font-bold text-slate-700 dark:text-zinc-200 shrink-0">
                              {api.method}
                            </span>
                            <span className="text-xs font-mono text-slate-800 dark:text-zinc-200 truncate">
                              {api.endpoint}
                            </span>
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
