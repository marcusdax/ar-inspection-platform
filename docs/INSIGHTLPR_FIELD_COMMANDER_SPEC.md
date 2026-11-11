# InsightLPR / Field Commander Integration
# NVIN Mobile OCR & AR Verification Layer

**Document Version:** 1.0  
**Date:** April 2026  
**Classification:** Technical Specification

---

## 1. Executive Summary

This document describes the integration of the AR Inspection Platform with the
National Vehicle Intelligence Network (NVIN) via InsightLPR and the Odasi AI engine
stack. The integration adds mobile OCR plate scanning, AR field verification,
Ghost Mode covert operations, and LuminNode swarm capabilities.

| Capability | Before | After | Delta |
|---|---|---|---|
| Network Nodes | 50,000 fixed LPR | 150,000+ mixed | 3× |
| Mobile Coverage | Limited | Unlimited (smartphones) | 10×+ |
| Field Verification | Manual | AR real-time overlay | 40% faster |
| Covert Operations | None | Ghost Mode (Tor + PQC) | New |
| 360° Stakeouts | None | LuminNode Swarm | New |
| Agent Compensation | Manual | Automated DTA | 50% lower cost |

---

## 2. System Architecture

```
Field Commander Mobile App (React Native + TypeScript)
  ├── OCR Engine (TFLite)          ← < 200 ms, 95% daylight accuracy
  ├── AR Overlay (ARKit / ARCore)  ← < 50 ms frame-to-frame
  ├── Ghost Mode (Tor + PQC)       ← silent burst upload, GPS spoof
  └── LuminNode Controller          ← up to 12 mesh cameras
          │
          ▼
  NVIN Gateway (Odasi)
  ├── NADE  — Neuromorphic Anomaly Detection Engine
  ├── GIE   — Geospatial Intelligence Engine
  ├── BNE   — Behavioural Network Engine
  └── KDA   — Knowledge-Driven Arbitration (fusion layer)
          │
          ▼
  Blockchain Layer (Polygon)
  └── CitizenLedgerDTA  — ETH + TCR automated payout
```

---

## 3. OCR Engine

**Framework:** TensorFlow Lite 2.15+  
**Architecture:** CNN + LSTM + CTC (MobileNetV3 backbone)  
**Target latency:** < 200 ms (Pixel 6)

| Condition | Accuracy | Latency |
|---|---|---|
| Daylight, clear | 97% | < 100 ms |
| Night, well-lit | 92% | < 200 ms |
| Night, low-light | 85% | < 250 ms |
| Rain / snow | 88% | < 200 ms |

See `apps/mobile/src/services/InsightLPRBridge.ts` and  
`shared/src/services/OdasiEngine.ts` for implementation.

---

## 4. AR Overlay

Real-time bounding-box annotations are rendered via `@viro-community/react-viro`
(ARKit on iOS, ARCore on Android). Each detected plate shows:

- Plate text in status colour (RED / ORANGE / YELLOW / GREEN)
- Confidence percentage
- KDA / NADE / GIE / BNE scores (configurable)
- Action badge (e.g. `🚨 RESPOND NOW`, `💰 DTA PAYOUT`)

See `apps/mobile/src/components/ARPlateOverlay.tsx`.

---

## 5. Ghost Mode

One-tap covert operation mode:

1. Establishes Tor circuit (SOCKS5 via `TOR_SOCKS_PORT`)
2. Generates ephemeral Kyber-1024 key pair (PQC)
3. Optionally spoofs GPS broadcast
4. Encrypts local storage (QRC Vault)
5. Queues evidence for silent burst upload

---

## 6. LuminNode Swarm

| Spec | Value |
|---|---|
| Sensor | 4K Sony IMX477, 12 MP |
| FOV | 120° |
| IR | 940 nm night vision |
| Battery | 10,000 mAh / ~8 h |
| Connectivity | BLE 5.0 + WiFi Direct |
| Weather | IP67 |
| Max nodes | 12 per swarm |

Mesh topology: PRIMARY → RELAY → LEAF.  
Watchdog mode: 1-second polling, alert on confidence > 0.85.

---

## 7. DTA Smart Contract

Deployed on Polygon. Contract: `CitizenLedgerDTA` (ERC-20 + AccessControl).

| Confidence | Payout Multiplier |
|---|---|
| ≥ 95 | 2× base |
| 90–94 | 1.5× base |
| 85–89 | 1× base (default $500) |

Each payout also mints TCR (Truth Credit) at 1% of ETH value.

---

## 8. API Reference

See `docs/openapi-nvin.yaml` (in field-commander repo) for the full OpenAPI 3.0 spec.

| Method | Path | Description |
|---|---|---|
| POST | `/v1/ocr/submit` | Submit plate capture → KDA analysis |
| POST | `/v1/dta/payout` | Trigger DTA smart contract payout |
| POST | `/v1/swarm/register` | Register LuminNode swarm |
| POST | `/v1/sessions` | Create AR inspection session |
| POST | `/v1/sessions/:id/detect` | Submit plate detection in session |
| POST | `/v1/sessions/:id/close` | Close session → inspection report |
| POST | `/v1/hotlist/check` | Check if plate is on NVIN hotlist |

---

## 9. Key Files

### AR Inspection Platform (`ar-inspection-platform`)

```
shared/src/
  types/nvin.ts              — NVIN/InsightLPR/Odasi type definitions
  services/OdasiEngine.ts    — NADE, GIE, BNE, KDA engine client
  utils/plateUtils.ts        — normalise, validate, hash, colour

apps/mobile/src/
  services/InsightLPRBridge.ts   — AR session ↔ Odasi integration
  components/ARPlateOverlay.tsx  — AR bounding-box / badge overlay
  hooks/usePlateDetection.ts     — React hook: detection + session mgmt
  hooks/useInspectionReport.ts   — React hook: session summary report

backend/src/
  services/InsightLPRService.ts  — Server-side session management
  routes/lpr.ts                  — REST endpoints
```

### Field Commander (`field-commander`)

```
mobile-app/src/
  types/nvin.ts, ocr.ts, ghostMode.ts, luminNode.ts
  services/OCRService.ts           — TFLite inference
  services/NVINService.ts          — NVIN gateway client
  services/GhostModeController.ts  — Tor + PQC + GPS spoof
  services/LuminNodeSwarm.ts       — BLE mesh controller
  services/MagicMomentCapture.ts   — 15-second evidence buffer
  components/PlateAROverlay.tsx    — AR overlay (Viro)
  components/OCRCamera.tsx         — Camera + OCR + NVIN pipeline
  hooks/useOCR.ts, useGhostMode.ts, useLuminNode.ts

backend/src/
  services/NVINGateway.ts    — InsightLPR analysis pipeline
  services/OdasiEngine.ts    — NADE / GIE / BNE / KDA
  routes/ocr.ts, dta.ts, swarm.ts

blockchain/
  contracts/CitizenLedgerDTA.sol  — DTA ERC-20 payout contract
  scripts/deploy.ts               — Hardhat deploy script
  test/CitizenLedgerDTA.test.ts   — Unit tests

docs/openapi-nvin.yaml  — Full OpenAPI 3.0 spec
```

---

## 10. Glossary

| Term | Definition |
|---|---|
| DTA | Direct Tokenized Attribution — blockchain agent compensation |
| Ghost Mode | Covert ops: Tor routing + GPS spoof + PQC encryption |
| KDA | Knowledge-Driven Arbitration — Odasi fusion layer |
| LuminNode | 4K wireless camera node for swarm deployment |
| Magic Moment | 15-second multi-sensory evidence capture |
| NADE | Neuromorphic Anomaly Detection Engine |
| NVIN | National Vehicle Intelligence Network |
| PQC | Post-Quantum Cryptography (Kyber-1024) |
| TCR | Truth Credit Token — ERC-20 reward currency |
| GIE | Geospatial Intelligence Engine |
| BNE | Behavioural Network Engine |
