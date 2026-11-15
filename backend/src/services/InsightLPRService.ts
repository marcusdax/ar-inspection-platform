/**
 * InsightLPRService — Backend integration for the AR Inspection Platform
 * Manages inspection sessions, cryptographic Merkle provenance chains,
 * privacy-preserving SHA-256 hotlist checks, and Odasi AI engine calls.
 */

import { OdasiEngine, computeSessionMerkleRoot, sha256HexSync } from '../../../shared/src/services/OdasiEngine.ts';
import { hashPlate, normalisePlate } from '../../../shared/src/utils/plateUtils.ts';
import type {
  PlateDetection,
  InsightLPRResult,
  InspectionSession,
  InspectionReport,
  GeoPoint,
} from '../../../shared/src/types/nvin';

const DEFAULT_HOTLIST_PLATES = [
  'STL909',
  'HOT999',
  'WAR404',
  'X9988A',
  'TX4829A',
];

export class InsightLPRService {
  private odasi = new OdasiEngine();
  private sessions = new Map<string, InspectionSession>();
  private hotlistHashes = new Set<string>();

  constructor(seedPlates: string[] = DEFAULT_HOTLIST_PLATES) {
    for (const plate of seedPlates) {
      const normalised = normalisePlate(plate);
      this.hotlistHashes.add(sha256HexSync(normalised));
    }
  }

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

    const prevHash =
      session.results.length > 0
        ? session.results[session.results.length - 1].chainHash
        : '0'.repeat(64);

    const result = await this.odasi.analyze(clean, location, prevHash);

    // Cross-check privacy-safe SHA-256 hotlist set
    const { match: onHotlist } = await this.checkHotlist(clean.plateText);
    if (onHotlist && !result.hotlistMatch) {
      result.hotlistMatch = true;
      result.alertLevel = 'RED';
      result.recommendedAction = 'IMMEDIATE_RESPONSE';
    }

    session.results.push(result);
    return result;
  }

  closeSession(sessionId: string): InspectionReport {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);

    session.status = 'COMPLETED';
    const chainHashes = session.results.map(r => r.chainHash);
    const merkleRootHash = computeSessionMerkleRoot(chainHashes);
    const headChainHash =
      chainHashes.length > 0 ? chainHashes[chainHashes.length - 1] : '0'.repeat(64);

    return {
      session,
      totalScanned: session.detections.length,
      hotlistMatches: session.results.filter(r => r.hotlistMatch).length,
      highRiskCount: session.results.filter(r => ['ORANGE', 'RED'].includes(r.alertLevel)).length,
      dtaTriggered: session.results.filter(r => r.recommendedAction === 'TRIGGER_DTA').length,
      generatedAt: Date.now(),
      exportFormat: 'JSON',
      merkleRootHash,
      headChainHash,
    };
  }

  getSession(sessionId: string): InspectionSession | undefined {
    return this.sessions.get(sessionId);
  }

  registerHotlistPlate(plateText: string): string {
    const normalised = normalisePlate(plateText);
    const plateHash = sha256HexSync(normalised);
    this.hotlistHashes.add(plateHash);
    return plateHash;
  }

  async checkHotlist(plateText: string): Promise<{ match: boolean; plateHash: string }> {
    const plateHash = await hashPlate(plateText);
    return {
      match: this.hotlistHashes.has(plateHash),
      plateHash,
    };
  }
}

export const insightLPRService = new InsightLPRService();
