'use client';

import React, { useState, useEffect } from 'react';
import { Navbar, TabType } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { RepoScannerView } from './components/RepoScannerView';
import { ServiceCatalogView } from './components/ServiceCatalogView';
import { ArchitectureGraphView } from './components/ArchitectureGraphView';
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
  const [nodes, setNodes] = useState<any[]>([]);
  const [edges, setEdges] = useState<any[]>([]);
  const [impactReport, setImpactReport] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState<boolean>(false);

  // Auto-scan sample monorepo on initial mount so user immediately sees live data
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

      // Fetch Graph Data
      if (data.project && data.project.id) {
        const graphRes = await fetch(`${API_BASE}/projects/${data.project.id}/graph`);
        if (graphRes.ok) {
          const graphData = await graphRes.json();
          setNodes(graphData.nodes || []);
          setEdges(graphData.edges || []);
        }
      }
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

      // Fetch Graph Data
      if (data.project && data.project.id) {
        const graphRes = await fetch(`${API_BASE}/projects/${data.project.id}/graph`);
        if (graphRes.ok) {
          const graphData = await graphRes.json();
          setNodes(graphData.nodes || []);
          setEdges(graphData.edges || []);
        }
      }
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activeProjectName={project ? project.name : undefined}
        architectureType={project?.architectureType || architecture?.architectureType}
        hasActiveReport={!!impactReport}
        onOpenGitHubModal={() => setIsGitHubModalOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'dashboard' && (
          <DashboardView
            project={project}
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

        {activeTab === 'graph' && (
          <ArchitectureGraphView
            nodes={nodes}
            edges={edges}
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
      </main>

      <GitHubConnectModal
        isOpen={isGitHubModalOpen}
        onClose={() => setIsGitHubModalOpen(false)}
        apiBase={API_BASE}
        onSelectRepo={handleGitHubAnalyze}
        isLoading={isLoading}
      />

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500 font-mono">
        <p>API Change Impact Analyzer • Monolithic & Microservice AST Traversal & GitHub Integration</p>
      </footer>
    </div>
  );
}

