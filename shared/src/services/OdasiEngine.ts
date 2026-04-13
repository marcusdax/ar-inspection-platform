/**
 * OdasiEngine — Shared client wrapper for InsightLPR / Odasi AI microservices
 * Used by both the AR mobile app and backend to query NADE, GIE, BNE, and KDA.
 */

import type {
  NADERequest, NADEResult,
  GIERequest, GIEResult,
  BNERequest, BNEResult,
  KDAResult,
  ActionCode, AlertLevel,
  PlateDetection, InsightLPRResult,
  GeoPoint,
} from '../types/nvin';

const ODASI_BASE_URL = process.env.ODASI_BASE_URL ?? 'https://odasi.nvin.network';
const TIMEOUT_MS = 8_000;

async function post<T>(path: string, body: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(`${ODASI_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`Odasi ${path} error: ${resp.status}`);
    return resp.json() as Promise<T>;
  } finally {
    clearTimeout(timer);
  }
}

export class OdasiEngine {
  /**
   * NADE — Neuromorphic Anomaly Detection Engine
   */
  async nade(req: NADERequest): Promise<NADEResult> {
    return post<NADEResult>('/nade/analyze', req);
  }

  /**
   * GIE — Geospatial Intelligence Engine
   */
  async gie(req: GIERequest): Promise<GIEResult> {
    return post<GIEResult>('/gie/analyze', req);
  }

  /**
   * BNE — Behavioural Network Engine
   */
  async bne(req: BNERequest): Promise<BNEResult> {
    return post<BNEResult>('/bne/analyze', req);
  }

  /**
   * Run all three engines in parallel and return KDA fusion.
   */
  async analyze(
    detection: PlateDetection,
    location: GeoPoint
  ): Promise<InsightLPRResult> {
    const ts = detection.detectedAt;

    const [nade, gie, bne] = await Promise.all([
      this.nade({ plateText: detection.plateText, confidence: detection.confidence, location, timestamp: ts }),
      this.gie({ plateText: detection.plateText, location, timestamp: ts }),
      this.bne({ plateText: detection.plateText, nadeScore: 0, gieRisk: 0 }), // scores filled after
    ]);

    const kda = this.fuseKDA(nade.anomalyScore, gie.geospatialRisk, bne.intentScore);

    return {
      detection,
      nadeScore: nade.anomalyScore,
      gieRisk: gie.geospatialRisk,
      bneIntent: bne.intentScore,
      kdaUnified: kda.unifiedScore,
      hotlistMatch: kda.unifiedScore >= 0.9,
      alertLevel: kda.alertLevel,
      recommendedAction: kda.recommendedAction,
      chainHash: this.buildChainHash(detection, kda),
    };
  }

  fuseKDA(nadeScore: number, gieRisk: number, bneIntent: number): KDAResult {
    const unifiedScore = nadeScore * 0.35 + gieRisk * 0.30 + bneIntent * 0.35;
    const alertLevel = this.deriveAlertLevel(unifiedScore);
    const recommendedAction = this.deriveAction(unifiedScore);
    return {
      unifiedScore,
      recommendedAction,
      alertLevel,
      engineContributions: { nade: nadeScore, gie: gieRisk, bne: bneIntent },
    };
  }

  // ---------------------------------------------------------------------------
  private deriveAlertLevel(score: number): AlertLevel {
    if (score >= 0.9) return 'RED';
    if (score >= 0.7) return 'ORANGE';
    if (score >= 0.5) return 'YELLOW';
    return 'GREEN';
  }

  private deriveAction(score: number): ActionCode {
    if (score >= 0.9) return 'IMMEDIATE_RESPONSE';
    if (score >= 0.75) return 'TRIGGER_DTA';
    if (score >= 0.6) return 'UPLOAD_EVIDENCE';
    if (score >= 0.4) return 'ALERT';
    if (score >= 0.2) return 'MONITOR';
    return 'NO_ACTION';
  }

  private buildChainHash(detection: PlateDetection, kda: KDAResult): string {
    const raw = `${detection.plateText}:${detection.detectedAt}:${kda.unifiedScore.toFixed(4)}`;
    // Production: SubtleCrypto SHA-256
    return btoa(raw).replace(/=/g, '').slice(0, 32);
  }
}

export const odasiEngine = new OdasiEngine();
