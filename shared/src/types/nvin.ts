/**
 * Shared NVIN / InsightLPR type definitions
 * Used by both the AR mobile app and backend services.
 */

export interface PlateDetection {
  plateText: string;
  confidence: number;
  boundingBox: BoundingBox;
  detectedAt: number;           // Unix ms
  frameId: string;
  sourceNodeId?: string;        // LuminNode ID if from swarm
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface GeoPoint {
  lat: number;
  lon: number;
  accuracy?: number;
  altitude?: number;
}

export interface InsightLPRResult {
  detection: PlateDetection;
  nadeScore: number;            // Neuromorphic anomaly (0–1)
  gieRisk: number;              // Geospatial risk (0–1)
  bneIntent: number;            // Behavioural intent (0–1)
  kdaUnified: number;           // KDA fusion output (0–1)
  hotlistMatch: boolean;
  alertLevel: AlertLevel;
  recommendedAction: ActionCode;
  chainHash: string;
  vehicleInfo?: VehicleInfo;
}

export type AlertLevel = 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED';

export type ActionCode =
  | 'NO_ACTION'
  | 'MONITOR'
  | 'ALERT'
  | 'IMMEDIATE_RESPONSE'
  | 'UPLOAD_EVIDENCE'
  | 'TRIGGER_DTA';

export interface VehicleInfo {
  make?: string;
  model?: string;
  year?: number;
  color?: string;
  registeredState?: string;
  stolenSince?: string;
  caseNumber?: string;
  listedValue?: number;
}

// ─── Odasi Engine Interfaces ────────────────────────────────────────────────

export interface NADERequest {
  plateText: string;
  confidence: number;
  location: GeoPoint;
  timestamp: number;
  priorSightings?: number;
}

export interface NADEResult {
  anomalyScore: number;
  anomalyType?: 'ROUTE_DEVIATION' | 'SPEED_ANOMALY' | 'REPEAT_SIGHTING' | 'STAGING';
  confidence: number;
  contributingFeatures: string[];
}

export interface GIERequest {
  location: GeoPoint;
  plateText: string;
  timestamp: number;
}

export interface GIEResult {
  geospatialRisk: number;
  predictedRoute?: string[];
  nearestHotZoneDistM?: number;
  clusterLabel?: string;
}

export interface BNERequest {
  plateText: string;
  nadeScore: number;
  gieRisk: number;
  vehicleHistory?: VehicleHistoryEntry[];
}

export interface VehicleHistoryEntry {
  timestamp: number;
  location: GeoPoint;
  eventType: string;
}

export interface BNEResult {
  behaviorLabel: string;
  intentScore: number;
  recoveryLikelihood: number;
  confidenceInterval: [number, number];
}

export interface KDAResult {
  unifiedScore: number;
  recommendedAction: ActionCode;
  alertLevel: AlertLevel;
  engineContributions: {
    nade: number;
    gie: number;
    bne: number;
  };
}

// ─── Inspection Context (AR platform specific) ───────────────────────────

export interface InspectionSession {
  sessionId: string;
  inspectorId: string;
  startedAt: number;
  location: GeoPoint;
  detections: PlateDetection[];
  results: InsightLPRResult[];
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
}

export interface InspectionReport {
  session: InspectionSession;
  totalScanned: number;
  hotlistMatches: number;
  highRiskCount: number;
  dtaTriggered: number;
  generatedAt: number;
  exportFormat: 'JSON' | 'PDF' | 'CSV';
  merkleRootHash?: string;
  headChainHash?: string;
}
