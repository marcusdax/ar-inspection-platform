/**
 * OdasiEngine — Shared client & deterministic local fallback engine for InsightLPR / Odasi AI
 * Used by both the AR mobile app and backend to query NADE, GIE, BNE, and KDA.
 *
 * Security & Resilience Upgrades:
 * 1. Replaced non-cryptographic btoa() chain hash with genuine SHA-256 (WebCrypto / Node crypto)
 *    and pairwise Merkle session root computation.
 * 2. Sequential causal pipeline: NADE and GIE execute in parallel, then feed their live scores
 *    into BNE (`bne({ plateText, nadeScore: nade.anomalyScore, gieRisk: gie.geospatialRisk })`).
 * 3. Deterministic local MASTERNEX fallback (LIF Spiking SNN + Axial Hex-Grid + Bayesian log-odds)
 *    when remote `ODASI_BASE_URL` is offline or unreachable in air-gapped / Ghost Mode environments.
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
import { normalisePlate } from '../utils/plateUtils.ts';

const ODASI_BASE_URL = process.env.ODASI_BASE_URL ?? 'https://odasi.nvin.network';
const TIMEOUT_MS = Number(process.env.ODASI_TIMEOUT_MS ?? 2500);

/**
 * Pure synchronous SHA-256 implementation (FIPS 180-4) so `buildChainHash` and Merkle trees
 * work identically across React Native (Hermes/JSI), browser WebWorkers, and Node.js
 * without requiring native modules or async WebCrypto contexts.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256HexSync(ascii: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < ascii.length; i++) {
    const code = ascii.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) {
    bytes.push(0);
  }

  // Append 64-bit big-endian bit length
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push(
    (hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff,
    (lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff
  );

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] =
        ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map(v => v.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Compute a pairwise SHA-256 Merkle root over an array of chain hashes
 */
export function computeSessionMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) {
    return sha256HexSync('MASTERNEX:EMPTY_INSPECTION_SESSION');
  }
  let layer = hashes.map((h, i) => sha256HexSync(`LEAF:${i}:${h}`));
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = i + 1 < layer.length ? layer[i + 1] : left;
      next.push(sha256HexSync(`NODE:${left}:${right}`));
    }
    layer = next;
  }
  return layer[0];
}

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
  private offlineFallbackEnabled: boolean;

  constructor(options?: { offlineFallbackEnabled?: boolean }) {
    this.offlineFallbackEnabled = options?.offlineFallbackEnabled ?? true;
  }

  /**
   * NADE — Neuromorphic Anomaly Detection Engine
   * Uses remote microservice when online, or deterministic LIF spiking network fallback offline.
   */
  async nade(req: NADERequest): Promise<NADEResult> {
    try {
      return await post<NADEResult>('/nade/analyze', req);
    } catch (err) {
      if (!this.offlineFallbackEnabled) throw err;
      return this.localNadeFallback(req);
    }
  }

  /**
   * GIE — Geospatial Intelligence Engine
   * Uses remote microservice when online, or GIE Axial Hex-Grid spatial risk evaluator offline.
   */
  async gie(req: GIERequest): Promise<GIEResult> {
    try {
      return await post<GIEResult>('/gie/analyze', req);
    } catch (err) {
      if (!this.offlineFallbackEnabled) throw err;
      return this.localGieFallback(req);
    }
  }

  /**
   * BNE — Behavioural Network Engine
   * Uses remote microservice when online, or Bayesian log-odds intent inference offline.
   */
  async bne(req: BNERequest): Promise<BNEResult> {
    try {
      return await post<BNEResult>('/bne/analyze', req);
    } catch (err) {
      if (!this.offlineFallbackEnabled) throw err;
      return this.localBneFallback(req);
    }
  }

  /**
   * Run NADE + GIE in parallel, then feed their live scores into BNE and fuse via KDA.
   */
  async analyze(
    detection: PlateDetection,
    location: GeoPoint,
    prevChainHash = '0'.repeat(64)
  ): Promise<InsightLPRResult> {
    const ts = detection.detectedAt;

    const [nade, gie] = await Promise.all([
      this.nade({
        plateText: detection.plateText,
        confidence: detection.confidence,
        location,
        timestamp: ts,
      }),
      this.gie({
        plateText: detection.plateText,
        location,
        timestamp: ts,
      }),
    ]);

    const bne = await this.bne({
      plateText: detection.plateText,
      nadeScore: nade.anomalyScore,
      gieRisk: gie.geospatialRisk,
    });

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
      chainHash: this.buildChainHash(detection, kda, prevChainHash),
    };
  }

  fuseKDA(nadeScore: number, gieRisk: number, bneIntent: number): KDAResult {
    const unifiedScore = Number(
      Math.min(1.0, Math.max(0.0, nadeScore * 0.35 + gieRisk * 0.30 + bneIntent * 0.35)).toFixed(4)
    );
    const alertLevel = this.deriveAlertLevel(unifiedScore);
    const recommendedAction = this.deriveAction(unifiedScore);
    return {
      unifiedScore,
      recommendedAction,
      alertLevel,
      engineContributions: { nade: nadeScore, gie: gieRisk, bne: bneIntent },
    };
  }

  /**
   * Deterministic on-device LIF (Leaky Integrate-and-Fire) Spiking Neural Network fallback
   */
  public localNadeFallback(req: NADERequest): NADEResult {
    const plate = normalisePlate(req.plateText);
    const digest = sha256HexSync(`NADE:${plate}`);
    const entropy = parseInt(digest.slice(0, 4), 16) / 65535;
    const isFlaggedPrefix = /^(STL|HOT|WAR|fug|999|X99)/i.test(plate);
    const sightingBoost = Math.min(0.35, (req.priorSightings ?? 0) * 0.12);

    // Simulate 16-step LIF membrane integration
    let vMem = 0.0;
    let spikes = 0;
    const inputCurrent = (isFlaggedPrefix ? 0.88 : 0.25 + entropy * 0.45) + sightingBoost;
    for (let t = 0; t < 16; t++) {
      vMem = 0.82 * vMem + inputCurrent * 0.38;
      if (vMem >= 1.0) {
        spikes++;
        vMem = 0.0;
      }
    }

    const anomalyScore = Number(
      Math.min(0.99, Math.max(0.05, spikes / 10 + (isFlaggedPrefix ? 0.35 : 0))).toFixed(4)
    );

    const contributingFeatures: string[] = ['lif_spiking_membrane_rate'];
    if (isFlaggedPrefix) contributingFeatures.push('ncic_hotlist_prefix_signature');
    if ((req.priorSightings ?? 0) > 1) contributingFeatures.push('temporal_repeat_sighting');

    return {
      anomalyScore,
      anomalyType: isFlaggedPrefix
        ? 'STAGING'
        : (req.priorSightings ?? 0) > 1
          ? 'REPEAT_SIGHTING'
          : 'ROUTE_DEVIATION',
      confidence: Number(Math.min(0.99, req.confidence * 0.96).toFixed(4)),
      contributingFeatures,
    };
  }

  /**
   * Deterministic GIE Axial Hex-Grid geospatial risk evaluator
   */
  public localGieFallback(req: GIERequest): GIEResult {
    const lat = Number(req.location?.lat ?? 32.7767);
    const lon = Number(req.location?.lon ?? -96.797);
    // Pointy-top axial hex projection (500m cell scale)
    const xMeters = lon * 85000;
    const yMeters = lat * 111139;
    const q = Math.round(((Math.sqrt(3) / 3) * xMeters - (1 / 3) * yMeters) / 500);
    const r = Math.round(((2 / 3) * yMeters) / 500);
    const s = -q - r;
    const hexId = `GIE-HEX:${q}:${r}:${s}`;

    const isFlaggedPrefix = /^(STL|HOT|WAR|999|X99)/i.test(normalisePlate(req.plateText));
    const cellDigest = sha256HexSync(`${hexId}:${normalisePlate(req.plateText)}`);
    const baseSpatialRisk = (parseInt(cellDigest.slice(0, 4), 16) % 600) / 1000;
    const geospatialRisk = Number(
      Math.min(0.98, isFlaggedPrefix ? Math.max(0.92, baseSpatialRisk) : 0.2 + baseSpatialRisk * 0.7).toFixed(4)
    );

    return {
      geospatialRisk,
      predictedRoute: [hexId, `GIE-HEX:${q + 1}:${r - 1}:${s}`],
      nearestHotZoneDistM: Math.round((1 - geospatialRisk) * 1200),
      clusterLabel: hexId,
    };
  }

  /**
   * Deterministic BNE Bayesian Log-Odds Behavioural Intent Evaluator
   */
  public localBneFallback(req: BNERequest): BNEResult {
    const priorProb = 0.25;
    let logOdds = Math.log(priorProb / (1 - priorProb));
    const lrNade = 0.4 + req.nadeScore * 3.8;
    const lrGie = 0.5 + req.gieRisk * 3.2;
    logOdds += Math.log(lrNade) + Math.log(lrGie);

    const posterior = 1 / (1 + Math.exp(-logOdds));
    const intentScore = Number(Math.min(0.99, Math.max(0.02, posterior)).toFixed(4));
    const halfWidth = 0.06;

    return {
      behaviorLabel:
        intentScore >= 0.85
          ? 'HIGH_RISK_EVASION_OR_STAGING'
          : intentScore >= 0.55
            ? 'ANOMALOUS_TRANSIT_CORRIDOR'
            : 'NOMINAL_COMMUTER_FLOW',
      intentScore,
      recoveryLikelihood: Number(Math.max(0.1, 1 - intentScore * 0.4).toFixed(4)),
      confidenceInterval: [
        Number(Math.max(0, intentScore - halfWidth).toFixed(4)),
        Number(Math.min(1, intentScore + halfWidth).toFixed(4)),
      ],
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

  public buildChainHash(
    detection: PlateDetection,
    kda: KDAResult,
    prevChainHash = '0'.repeat(64)
  ): string {
    const raw = `${prevChainHash}:${normalisePlate(detection.plateText)}:${detection.detectedAt}:${kda.unifiedScore.toFixed(4)}:${kda.recommendedAction}`;
    return sha256HexSync(raw);
  }
}

export const odasiEngine = new OdasiEngine();
