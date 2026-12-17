export type TopologyType =
  | 'FRONTEND_ONLY'
  | 'BACKEND_ONLY'
  | 'FULLSTACK'
  | 'MONOLITH'
  | 'MICROSERVICES'
  | 'HYBRID';

export type ImpactChangeType =
  | 'FIELD_RENAMED'
  | 'FIELD_REMOVED'
  | 'ENDPOINT_REMOVED'
  | 'FIELD_TYPE_CHANGED';

export type ImpactSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type ImpactConfidence = 'CONFIRMED' | 'PROBABLE' | 'UNCERTAIN';

export interface UnsupportedFileInfo {
  relativePath: string;
  extension: string;
  language: string;
  reason: string;
}

export interface AnalysisCoverage {
  totalSourceFiles: number;
  supportedFiles: number;
  unsupportedFiles: UnsupportedFileInfo[];
  unsupportedLanguages: string[];
  warnings: string[];
}

export interface ArchitectureSummary {
  architectureType: 'MONOLITH' | 'MICROSERVICES';
  topology?: TopologyType | string;
  confidence?: number;
  reasons?: string[];
  monolithTiersDetected?: string[];
  detectedFrameworks?: string[];
  detectedLanguages?: string[];
}

export interface ProjectRecord {
  id: string;
  name: string;
  path: string;
  isGitHub?: boolean | null;
  githubOwner?: string | null;
  githubRepo?: string | null;
  githubBranch?: string | null;
  architectureType?: 'MONOLITH' | 'MICROSERVICES' | string | null;
  topology?: TopologyType | string | null;
  architectureReasons?: string[] | null;
  detectedFrameworks?: string[] | null;
  detectedLanguages?: string[] | null;
  analysisCoverage?: AnalysisCoverage | null;
  servicesCount?: number | null;
  apisCount?: number | null;
  referencesCount?: number | null;
  createdAt?: string;
}

export interface ServiceRecord {
  id: string;
  projectId?: string;
  name: string;
  rootPath: string;
  type?: string;
  role?: string;
}

export interface ApiEndpointRecord {
  id: string;
  serviceId: string;
  endpoint: string;
  method: string;
  responseFields?: string[];
  responseType?: 'json' | 'text' | 'empty' | string;
  framework?: string;
  contractSource?: string;
  filePath: string;
  lineNumber: number;
  snippet?: string;
}

export interface CodeEvidence {
  serviceId: string;
  serviceName: string;
  filePath: string;
  lineNumber: number;
  snippet: string;
  dependencyType: string;
  provenance?: string;
  confidence?: ImpactConfidence;
  confidenceReason?: string;
  description: string;
  isDirect?: boolean;
  isUncertain?: boolean;
}

export interface DependencyPathStep {
  step: number;
  from: string;
  to: string;
  relationship: string;
  description: string;
}

export interface ImpactReport {
  id: string;
  architectureType?: 'MONOLITH' | 'MICROSERVICES' | string;
  proposedChange: {
    projectId?: string;
    apiId: string;
    apiEndpoint?: string;
    apiMethod?: string;
    changeType: ImpactChangeType | string;
    targetField?: string;
    newField?: string;
    newType?: string;
  };
  severity: ImpactSeverity;
  summary: string;
  affectedServices: string[];
  affectedFiles: string[];
  directlyAffectedFiles?: string[];
  indirectlyAffectedFiles?: string[];
  uncertainFiles?: string[];
  confidenceBreakdown?: {
    confirmed?: number;
    probable?: number;
    uncertain?: number;
  };
  dependencyPath: DependencyPathStep[];
  evidence: CodeEvidence[];
  createdAt: string;
}

export interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  publicRepos: number;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  htmlUrl: string;
  description: string;
  defaultBranch: string;
  updatedAt: string;
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
}

export interface ImpactAnalyzePayload {
  projectId: string;
  apiId: string;
  changeType: ImpactChangeType;
  targetField?: string;
  newField?: string;
  newType?: string;
}

