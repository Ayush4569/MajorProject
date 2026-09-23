'use client';

import React, { useState } from 'react';
import { Network, Server, Code, FileCode, Tag, Filter, Info } from 'lucide-react';

interface GraphNode {
  id: string;
  label: string;
  type: 'SERVICE' | 'API' | 'FILE' | 'FIELD';
  metadata: Record<string, any>;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relationship: 'EXPOSES' | 'CALLS' | 'USES_FIELD' | 'BELONGS_TO';
  metadata: Record<string, any>;
}

interface ArchitectureGraphViewProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function ArchitectureGraphView({ nodes, edges }: ArchitectureGraphViewProps) {
  const [filterType, setFilterType] = useState<string>('ALL');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const filteredNodes = nodes.filter(n => filterType === 'ALL' || n.type === filterType);
  const selectedNode = nodes.find(n => n.id === selectedNodeId);

  const getNodeBadgeClass = (type: string) => {
    switch (type) {
      case 'SERVICE':
        return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40';
      case 'API':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'FILE':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      case 'FIELD':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      default:
        return 'bg-slate-500/20 text-slate-300 border-slate-500/40';
    }
  };

  const getNodeIcon = (type: string) => {
    switch (type) {
      case 'SERVICE':
        return <Server className="w-4 h-4 text-indigo-400" />;
      case 'API':
        return <Code className="w-4 h-4 text-emerald-400" />;
      case 'FILE':
        return <FileCode className="w-4 h-4 text-amber-400" />;
      case 'FIELD':
        return <Tag className="w-4 h-4 text-rose-400" />;
      default:
        return <Network className="w-4 h-4 text-slate-400" />;
    }
  };

  const getRelationshipBadge = (rel: string) => {
    switch (rel) {
      case 'EXPOSES':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'CALLS':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30';
      case 'USES_FIELD':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
      default:
        return 'bg-slate-500/10 text-slate-400 border-slate-500/30';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <Network className="w-5 h-5 text-indigo-400" />
          Architecture Dependency Graph
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Visual multi-layer dependency structure mapping Services, APIs, Files, and Field Usages.
        </p>
      </div>

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-xl">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-mono text-slate-400">FILTER NODE TYPE:</span>
          {['ALL', 'SERVICE', 'API', 'FILE', 'FIELD'].map(type => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`px-3 py-1 rounded-md text-xs font-mono transition-all cursor-pointer ${
                filterType === type
                  ? 'bg-indigo-600 text-white font-bold shadow'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        <div className="text-xs font-mono text-slate-400">
          Showing <span className="text-indigo-400 font-bold">{filteredNodes.length}</span> nodes, <span className="text-emerald-400 font-bold">{edges.length}</span> edges
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Nodes Canvas Grid */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-xs font-mono text-slate-400 uppercase tracking-wider">
            GRAPH NODES ({filteredNodes.length})
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[550px] overflow-y-auto pr-1">
            {filteredNodes.map(node => {
              const isSelected = selectedNodeId === node.id;
              return (
                <div
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-indigo-950/40 border-indigo-500 shadow-md shadow-indigo-950/50 ring-1 ring-indigo-500'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {getNodeIcon(node.type)}
                      <span className="font-semibold text-slate-100 text-sm truncate max-w-[180px]">
                        {node.label}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${getNodeBadgeClass(node.type)}`}>
                      {node.type}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Node Inspector & Edges List */}
        <div className="space-y-4">
          <h3 className="text-xs font-mono text-slate-400 uppercase tracking-wider">
            INSPECTOR & RELATIONSHIPS
          </h3>

          {selectedNode ? (
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  {getNodeIcon(selectedNode.type)}
                  <h4 className="font-bold text-slate-100 text-sm">{selectedNode.label}</h4>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${getNodeBadgeClass(selectedNode.type)}`}>
                  {selectedNode.type}
                </span>
              </div>

              {/* Connected Edges */}
              <div className="space-y-2">
                <span className="text-xs font-mono text-slate-400">CONNECTED DEPENDENCY EDGES:</span>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {edges
                    .filter(e => e.source === selectedNode.id || e.target === selectedNode.id)
                    .map(edge => {
                      const isSource = edge.source === selectedNode.id;
                      const connectedNodeId = isSource ? edge.target : edge.source;
                      const connectedNode = nodes.find(n => n.id === connectedNodeId);

                      return (
                        <div key={edge.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${getRelationshipBadge(edge.relationship)}`}>
                              {edge.relationship}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {isSource ? 'OUTBOUND →' : '← INBOUND'}
                            </span>
                          </div>
                          <p className="font-mono text-slate-300 font-medium truncate">
                            {connectedNode ? connectedNode.label : connectedNodeId}
                          </p>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-xl bg-slate-900 border border-slate-800 text-center space-y-2">
              <Info className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                Click any graph node to inspect its incoming and outgoing relationships.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
