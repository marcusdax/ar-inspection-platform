/**
 * InsightLPRService — Backend integration for the AR Inspection Platform
 * Manages inspection sessions and proxies Odasi AI engine calls.
 */

import { OdasiEngine } from '../../../shared/src/services/OdasiEngine';
import { hashPlate, normalisePlate } from '../../../shared/src/utils/plateUtils';
import type {
  PlateDetection,
  InsightLPRResult,
  InspectionSession,
  InspectionReport,
  GeoPoint,
} from '../../../shared/src/types/nvin';

export class InsightLPRService {
  private odasi = new OdasiEngine();
  private sessions = new Map<string, InspectionSession>();

  createSession(inspectorId: string, location: GeoPoint): InspectionSession {
    const session: InspectionSession = {
      sessionId: `s_${Date.now()}_${inspectorId}`,
      inspectorId,
      startedAt: Date.now(),
      location,
      detections: [],
      results: [],
      status: 'ACTIVE',
    };
    this.sessions.set(session.sessionId, session);
    return session;
  }

  async analyzeDetection(
    sessionId: string,
    detection: PlateDetection,
    location: GeoPoint
  ): Promise<InsightLPRResult> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);
    if (session.status !== 'ACTIVE') throw new Error('Session is not active');

    const clean: PlateDetection = {
      ...detection,
      plateText: normalisePlate(detection.plateText),
    };
    session.detections.push(clean);

    const result = await this.odasi.analyze(clean, location);
    session.results.push(result);
    return result;
  }

  closeSession(sessionId: string): InspectionReport {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);

    session.status = 'COMPLETED';

    return {
      session,
      totalScanned: session.detections.length,
      hotlistMatches: session.results.filter(r => r.hotlistMatch).length,
      highRiskCount: session.results.filter(r => ['ORANGE', 'RED'].includes(r.alertLevel)).length,
      dtaTriggered: session.results.filter(r => r.recommendedAction === 'TRIGGER_DTA').length,
      generatedAt: Date.now(),
      exportFormat: 'JSON',
    };
  }

  getSession(sessionId: string): InspectionSession | undefined {
    return this.sessions.get(sessionId);
  }

  async checkHotlist(plateText: string): Promise<{ match: boolean; plateHash: string }> {
    const plateHash = await hashPlate(plateText);
    // Production: query Redis SMEMBERS hotlist_hashes
    return { match: false, plateHash };
  }
}

export const insightLPRService = new InsightLPRService();
