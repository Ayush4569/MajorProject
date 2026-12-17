'use client';

import React, { useState, useEffect } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { SidebarNav, TopCommandBar, TabType } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { RepoScannerView } from './components/RepoScannerView';
import { ServiceCatalogView } from './components/ServiceCatalogView';
import { ChangeAnalyzerView } from './components/ChangeAnalyzerView';
import { ImpactReportView } from './components/ImpactReportView';
import { GitHubConnectModal } from './components/GitHubConnectModal';

const API_BASE = 'http://localhost:8000/api';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [project, setProject] = useState<any>(null);
  const [architecture, setArchitecture] = useState<any>(null);
  const [services, setServices] = useState<any[]>([]);
  const [apis, setApis] = useState<any[]>([]);
  const [selectedApiId, setSelectedApiId] = useState<string>('');
  const [impactReport, setImpactReport] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    handleScanRepository('sample');
  }, []);

  const handleScanRepository = async (repoPath: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/projects/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoPath })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Repository scan failed');
      }

      setProject(data.project);
      setArchitecture(data.architecture || null);
      setServices(data.services || []);
      setApis(data.apis || []);
    } catch (err: any) {
      console.error('Scan error:', err);
      setError(err.message || 'Failed to connect to backend server. Make sure backend is running on port 8000.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGitHubAnalyze = async (payload: {
    token: string;
    owner: string;
    repo: string;
    branch: string;
  }) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/github/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${payload.token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'GitHub repository analysis failed');
      }

      setProject(data.project);
      setArchitecture(data.architecture || null);
      setServices(data.services || []);
      setApis(data.apis || []);
    } catch (err: any) {
      console.error('GitHub analysis error:', err);
      setError(err.message || 'GitHub repository analysis failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunImpactAnalysis = async (payload: {
    projectId: string;
    apiId: string;
    changeType: 'FIELD_RENAMED' | 'FIELD_REMOVED' | 'ENDPOINT_REMOVED' | 'FIELD_TYPE_CHANGED';
    targetField?: string;
    newField?: string;
    newType?: string;
  }) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/impact/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impact analysis failed');
      }

      setImpactReport(data.report);
      setActiveTab('report');
    } catch (err: any) {
      console.error('Impact analysis error:', err);
      setError(err.message || 'Impact analysis failed');
    } finally {
      setIsLoading(false);
    }
  };

  const topologyLabel = architecture?.topology || project?.topology || project?.architectureType;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-ambient-canvas text-slate-900 flex font-sans">
        <SidebarNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          activeProjectName={project?.name}
          architectureType={topologyLabel}
          hasActiveReport={!!impactReport}
          onOpenGitHubModal={() => setIsGitHubModalOpen(true)}
          isCollapsed={sidebarCollapsed}
          setIsCollapsed={setSidebarCollapsed}
          mobileOpen={mobileMenuOpen}
          setMobileOpen={setMobileMenuOpen}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <TopCommandBar
            activeTab={activeTab}
            activeProjectName={project?.name}
            architectureType={topologyLabel}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenGitHubModal={() => setIsGitHubModalOpen(true)}
            onLoadSample={() => handleScanRepository('sample')}
            isLoading={isLoading}
          />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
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
                    architecture={architecture}
                    apis={apis}
                    onNavigate={setActiveTab}
                    onLoadSample={() => handleScanRepository('sample')}
                    isLoading={isLoading}
                  />
                )}

                {activeTab === 'scanner' && (
                  <RepoScannerView
                    onScan={handleScanRepository}
                    onGitHubAnalyze={handleGitHubAnalyze}
                    isLoading={isLoading}
                    project={project}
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

          <footer className="border-t border-slate-200/70 bg-white/50 backdrop-blur-xs py-3.5 px-6 text-center text-xs text-slate-500">
            API Change Impact Analyzer • Static AST Dependency &amp; Contract Intelligence
          </footer>
        </div>

        <GitHubConnectModal
          isOpen={isGitHubModalOpen}
          onClose={() => setIsGitHubModalOpen(false)}
          apiBase={API_BASE}
          onSelectRepo={handleGitHubAnalyze}
          isLoading={isLoading}
        />
      </div>
    </MotionConfig>
  );
}
