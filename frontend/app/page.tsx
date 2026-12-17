'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { TopNavbar, TabType } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { RepoScannerView } from './components/RepoScannerView';
import { ServiceCatalogView } from './components/ServiceCatalogView';
import { ChangeAnalyzerView } from './components/ChangeAnalyzerView';
import { ImpactReportView } from './components/ImpactReportView';
import { GitHubConnectModal } from './components/GitHubConnectModal';
import { ToastContainer, ToastItem, ToastType } from './components/Toast';
import type {
  ProjectRecord,
  ArchitectureSummary,
  ServiceRecord,
  ApiEndpointRecord,
  ImpactReport,
  ImpactAnalyzePayload
} from './types/analyzer';

const API_BASE = 'http://localhost:8000/api';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [savedProjects, setSavedProjects] = useState<ProjectRecord[]>([]);
  const [architecture, setArchitecture] = useState<ArchitectureSummary | null>(null);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [apis, setApis] = useState<ApiEndpointRecord[]>([]);
  const [selectedApiId, setSelectedApiId] = useState<string>('');
  const [impactReport, setImpactReport] = useState<ImpactReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const stored = localStorage.getItem('impactlens_theme');
    if (stored === 'dark' || stored === 'light') {
      queueMicrotask(() => setTheme(stored));
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      queueMicrotask(() => setTheme('dark'));
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('impactlens_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type: ToastType, title: string, description?: string, idOverride?: string): string => {
      const id = idOverride || `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => {
        const filtered = prev.filter((t) => t.id !== id);
        return [...filtered.slice(-3), { id, type, title, description }];
      });
      if (type !== 'loading') {
        setTimeout(() => {
          dismissToast(id);
        }, 4200);
      }
      return id;
    },
    [dismissToast]
  );

  const fetchSavedProjects = useCallback(async (): Promise<ProjectRecord[]> => {
    try {
      const res = await fetch(`${API_BASE}/projects`);
      if (!res.ok) return [];
      const data = (await res.json()) as { projects?: ProjectRecord[] };
      const list = data.projects || [];
      setSavedProjects(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const handleSelectSavedProject = useCallback(
    async (projectId: string, silent = false) => {
      setIsLoading(true);
      setError(null);
      const toastId = !silent ? pushToast('loading', 'Loading saved project...') : undefined;

      try {
        const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}`);
        const data = (await res.json()) as {
          error?: string;
          project: ProjectRecord;
          architecture?: ArchitectureSummary | null;
          services?: ServiceRecord[];
          apis?: ApiEndpointRecord[];
        };
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load saved project');
        }
        setProject(data.project);
        setArchitecture(data.architecture || null);
        setServices(data.services || []);
        setApis(data.apis || []);
        setImpactReport(null);

        if (toastId) {
          pushToast(
            'success',
            `Loaded ${data.project.name}`,
            `${data.apis?.length || 0} APIs ready for analysis`,
            toastId
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load project';
        setError(msg);
        if (toastId) {
          pushToast('error', 'Failed to load project', msg, toastId);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [pushToast]
  );

  const handleScanRepository = useCallback(
    async (repoPath: string, silent = false) => {
      setIsLoading(true);
      setError(null);
      const toastId = !silent
        ? pushToast(
            'loading',
            'Scanning repository...',
            repoPath === 'sample' ? 'Analyzing sample payment-system' : repoPath
          )
        : undefined;

      try {
        const res = await fetch(`${API_BASE}/projects/scan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repoPath })
        });

        const data = (await res.json()) as {
          error?: string;
          project: ProjectRecord;
          architecture?: ArchitectureSummary | null;
          services?: ServiceRecord[];
          apis?: ApiEndpointRecord[];
        };
        if (!res.ok) {
          throw new Error(data.error || 'Repository scan failed');
        }

        setProject(data.project);
        setArchitecture(data.architecture || null);
        setServices(data.services || []);
        setApis(data.apis || []);
        setImpactReport(null);
        await fetchSavedProjects();

        if (toastId) {
          pushToast(
            'success',
            `Scanned ${data.project.name}`,
            `${data.apis?.length || 0} APIs & ${data.project.referencesCount || 0} references discovered`,
            toastId
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to connect to backend server. Make sure backend is running on port 8000.';
        setError(msg);
        if (toastId) {
          pushToast('error', 'Repository scan failed', msg, toastId);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [fetchSavedProjects, pushToast]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const existing = await fetchSavedProjects();
      if (cancelled) return;
      if (existing.length > 0) {
        await handleSelectSavedProject(existing[0].id, true);
      } else {
        await handleScanRepository('sample', true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGitHubAnalyze = async (payload: {
    token: string;
    owner: string;
    repo: string;
    branch: string;
  }) => {
    setIsLoading(true);
    setError(null);
    const toastId = pushToast(
      'loading',
      `Analyzing ${payload.owner}/${payload.repo}...`,
      `Fetching branch '${payload.branch}' & running AST scan`
    );

    try {
      const res = await fetch(`${API_BASE}/github/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${payload.token}`
        },
        body: JSON.stringify(payload)
      });

      const data = (await res.json()) as {
        error?: string;
        project: ProjectRecord;
        architecture?: ArchitectureSummary | null;
        services?: ServiceRecord[];
        apis?: ApiEndpointRecord[];
      };
      if (!res.ok) {
        throw new Error(data.error || 'GitHub repository analysis failed');
      }

      setProject(data.project);
      setArchitecture(data.architecture || null);
      setServices(data.services || []);
      setApis(data.apis || []);
      setImpactReport(null);
      await fetchSavedProjects();

      pushToast(
        'success',
        `Analyzed ${payload.owner}/${payload.repo}`,
        `${data.apis?.length || 0} APIs & ${data.project.referencesCount || 0} references discovered`,
        toastId
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub repository analysis failed';
      setError(msg);
      pushToast('error', 'GitHub analysis failed', msg, toastId);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunImpactAnalysis = async (payload: ImpactAnalyzePayload) => {
    setIsLoading(true);
    setError(null);
    const toastId = pushToast(
      'loading',
      'Calculating impact...',
      payload.targetField ? `Tracing references for '${payload.targetField}'` : 'Tracing endpoint callers'
    );

    try {
      const res = await fetch(`${API_BASE}/impact/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = (await res.json()) as { error?: string; report: ImpactReport };
      if (!res.ok) {
        throw new Error(data.error || 'Impact analysis failed');
      }

      setImpactReport(data.report);
      setActiveTab('report');
      pushToast(
        'success',
        `Impact Report Ready (${data.report.severity})`,
        `${data.report.affectedFiles?.length || 0} affected file(s) identified`,
        toastId
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impact analysis failed';
      setError(msg);
      pushToast('error', 'Impact analysis failed', msg, toastId);
    } finally {
      setIsLoading(false);
    }
  };

  const isCustomProject = Boolean(
    project &&
      project.name !== 'payment-system' &&
      !String(project.path || '').endsWith('/samples/payment-system')
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-ambient-canvas text-slate-900 dark:text-zinc-100 flex flex-col font-sans relative transition-colors duration-200">
        <div className="fixed inset-0 bg-editorial-hex pointer-events-none opacity-65 dark:opacity-100" />

        <TopNavbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          hasProject={!!project}
          projectName={project?.name}
          apisCount={apis.length}
          hasReport={!!impactReport}
          onOpenGitHub={() => setIsGitHubModalOpen(true)}
          savedProjects={savedProjects}
          apis={apis}
          onSelectSavedProject={(id) => handleSelectSavedProject(id)}
          onSelectApiForAnalysis={(apiId) => {
            setSelectedApiId(apiId);
            setActiveTab('analyzer');
          }}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <div className="relative z-10 flex-1 min-w-0 flex flex-col">
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'dashboard' && (
                  <DashboardView
                    project={project}
                    savedProjects={savedProjects}
                    onSelectProject={(id) => handleSelectSavedProject(id)}
                    architecture={architecture}
                    apis={apis}
                    isCustomProject={isCustomProject}
                    onNavigate={setActiveTab}
                    onLoadSample={() => handleScanRepository('sample')}
                    isLoading={isLoading}
                  />
                )}

                {activeTab === 'scanner' && (
                  <RepoScannerView
                    onScan={(p) => handleScanRepository(p)}
                    onGitHubAnalyze={handleGitHubAnalyze}
                    isLoading={isLoading}
                    project={project}
                    savedProjects={savedProjects}
                    onSelectProject={(id) => handleSelectSavedProject(id)}
                    isCustomProject={isCustomProject}
                    architecture={architecture}
                    error={error}
                    apiBase={API_BASE}
                  />
                )}

                {activeTab === 'catalog' && (
                  <ServiceCatalogView
                    services={services}
                    apis={apis}
                    onProposeChange={(apiId) => {
                      setSelectedApiId(apiId);
                      setActiveTab('analyzer');
                    }}
                  />
                )}

                {activeTab === 'analyzer' && (
                  <ChangeAnalyzerView
                    projectId={project ? project.id : ''}
                    apis={apis}
                    initialSelectedApiId={selectedApiId}
                    isCustomProject={isCustomProject}
                    onAnalyze={handleRunImpactAnalysis}
                    isLoading={isLoading}
                    error={error}
                  />
                )}

                {activeTab === 'report' && (
                  <ImpactReportView
                    report={impactReport}
                    onNewAnalysis={() => setActiveTab('analyzer')}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          <footer className="border-t border-slate-200/70 dark:border-white/10 bg-white/50 dark:bg-[#09090b]/70 backdrop-blur-xs py-3.5 px-6 text-center text-xs text-slate-500 dark:text-zinc-500">
            ImpactLens • Static AST Dependency &amp; Contract Intelligence
          </footer>
        </div>

        <GitHubConnectModal
          isOpen={isGitHubModalOpen}
          onClose={() => setIsGitHubModalOpen(false)}
          apiBase={API_BASE}
          onSelectRepo={handleGitHubAnalyze}
          isLoading={isLoading}
        />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
