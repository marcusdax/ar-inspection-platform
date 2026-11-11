/**
 * InsightLPRBridge — AR Inspection Platform ↔ InsightLPR/NVIN gateway
 * Connects AR inspection sessions to the Odasi AI engine stack.
 */

import { OdasiEngine } from '../../../../shared/src/services/OdasiEngine';
import { normalisePlate, hashPlate } from '../../../../shared/src/utils/plateUtils';
import type {
  PlateDetection,
  InsightLPRResult,
  InspectionSession,
  GeoPoint,
} from '../../../../shared/src/types/nvin';

export class InsightLPRBridge {
  private odasi: OdasiEngine;
  private activeSession: InspectionSession | null = null;

  constructor() {
    this.odasi = new OdasiEngine();
  }

  /**
   * Start a new AR inspection session.
   */
  startSession(inspectorId: string, location: GeoPoint): InspectionSession {
    this.activeSession = {
      sessionId: `insp_${Date.now()}_${inspectorId}`,
      inspectorId,
      startedAt: Date.now(),
      location,
      detections: [],
      results: [],
      status: 'ACTIVE',
    };
    return this.activeSession;
  }

  /**
   * Submit a plate detection from the AR camera for full InsightLPR analysis.
   * Results are appended to the active session.
   */
  async submitDetection(
    detection: PlateDetection,
    location: GeoPoint
  ): Promise<InsightLPRResult | null> {
    if (!this.activeSession || this.activeSession.status !== 'ACTIVE') {
      console.warn('[InsightLPRBridge] No active session');
      return null;
    }

    const normalisedPlate = normalisePlate(detection.plateText);
    const normalisedDetection: PlateDetection = { ...detection, plateText: normalisedPlate };

    this.activeSession.detections.push(normalisedDetection);

    try {
      const result = await this.odasi.analyze(normalisedDetection, location);
      this.activeSession.results.push(result);

      if (result.hotlistMatch) {
        console.warn(
          `[InsightLPRBridge] HOTLIST MATCH: ${normalisedPlate} | ` +
          `KDA=${result.kdaUnified.toFixed(2)} | action=${result.recommendedAction}`
        );
      }

      return result;
    } catch (err) {
      console.error('[InsightLPRBridge] Odasi analysis failed:', err);
      return null;
    }
  }

  /**
   * Pause or complete the current session.
   */
  endSession(status: 'PAUSED' | 'COMPLETED'): InspectionSession | null {
    if (!this.activeSession) return null;
    this.activeSession.status = status;
    const completed = this.activeSession;
    if (status === 'COMPLETED') this.activeSession = null;
    return completed;
  }

  get session(): InspectionSession | null {
    return this.activeSession;
  }

  /**
   * Generate a privacy-safe plate hash for hotlist checking.
   */
  async getPlateHash(plateText: string): Promise<string> {
    return hashPlate(plateText);
  }
}

export const insightLPRBridge = new InsightLPRBridge();
