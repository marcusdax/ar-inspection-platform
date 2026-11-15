import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OdasiEngine,
  sha256HexSync,
  computeSessionMerkleRoot,
} from '../shared/src/services/OdasiEngine.ts';
import { InsightLPRService } from '../backend/src/services/InsightLPRService.ts';
import { normalisePlate, isValidPlate, hashPlate } from '../shared/src/utils/plateUtils.ts';

test('FIPS 180-4 sha256HexSync matches Node native crypto SHA-256 vectors', async () => {
  const { createHash } = await import('node:crypto');
  const samples = [
    '',
    'abc',
    'STL909:1710000000000:0.9412:IMMEDIATE_RESPONSE',
    'MASTERNEX:EMPTY_INSPECTION_SESSION',
  ];
  for (const s of samples) {
    const expected = createHash('sha256').update(s, 'utf8').digest('hex');
    const actual = sha256HexSync(s);
    assert.equal(actual, expected, `Mismatch for input "${s}"`);
  }
});

test('OdasiEngine offline fallback feeds live NADE and GIE scores into BNE and fuses KDA', async () => {
  const engine = new OdasiEngine({ offlineFallbackEnabled: true });

  const hotPlate = {
    plateText: 'stl-909',
    confidence: 0.96,
    boundingBox: { x: 120, y: 80, width: 220, height: 64 },
    detectedAt: 1715000000000,
    frameId: 'frm_01',
  };
  const location = { lat: 32.7767, lon: -96.797 };

  const res = await engine.analyze(hotPlate, location);
  assert.ok(res.nadeScore > 0.6, `Expected high NADE score for flagged prefix, got ${res.nadeScore}`);
  assert.ok(res.gieRisk > 0.85, `Expected high GIE risk, got ${res.gieRisk}`);
  assert.ok(res.bneIntent > 0.7, `Expected BNE intent informed by NADE+GIE, got ${res.bneIntent}`);
  assert.ok(res.kdaUnified > 0.75);
  assert.equal(res.chainHash.length, 64);
});

test('InsightLPRService manages inspection session lifecycle, SHA-256 hotlist matching, and Merkle report root', async () => {
  const svc = new InsightLPRService(['STL909', 'HOT777']);
  const loc = { lat: 32.7767, lon: -96.797 };
  const session = svc.createSession('insp_42', loc);

  assert.equal(session.status, 'ACTIVE');
  assert.equal(isValidPlate('STL-909'), true);
  assert.equal(normalisePlate('stl-909'), 'STL909');

  const det1 = await svc.analyzeDetection(
    session.sessionId,
    {
      plateText: 'STL-909',
      confidence: 0.95,
      boundingBox: { x: 10, y: 20, width: 100, height: 40 },
      detectedAt: 1715000001000,
      frameId: 'f1',
    },
    loc
  );
  assert.equal(det1.hotlistMatch, true);
  assert.equal(det1.alertLevel, 'RED');
  assert.equal(det1.recommendedAction, 'IMMEDIATE_RESPONSE');

  const det2 = await svc.analyzeDetection(
    session.sessionId,
    {
      plateText: 'ABC-1234',
      confidence: 0.91,
      boundingBox: { x: 40, y: 60, width: 110, height: 42 },
      detectedAt: 1715000005000,
      frameId: 'f2',
    },
    loc
  );
  assert.notEqual(det1.chainHash, det2.chainHash);

  const report = svc.closeSession(session.sessionId);
  assert.equal(report.session.status, 'COMPLETED');
  assert.equal(report.totalScanned, 2);
  assert.ok(report.hotlistMatches >= 1);
  assert.equal(report.merkleRootHash?.length, 64);
  assert.equal(report.headChainHash, det2.chainHash);

  const expectedRoot = computeSessionMerkleRoot([det1.chainHash, det2.chainHash]);
  assert.equal(report.merkleRootHash, expectedRoot);

  // Dynamic hotlist registration
  svc.registerHotlistPlate('NEW-888');
  const check = await svc.checkHotlist('new 888');
  assert.equal(check.match, true);
  assert.equal(check.plateHash, await hashPlate('NEW888'));
});
