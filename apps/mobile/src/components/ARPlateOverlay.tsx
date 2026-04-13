/**
 * ARPlateOverlay — Real-time AR annotations for InsightLPR detections
 * Renders bounding boxes, alert badges, and Odasi score overlays
 * over detected licence plates in the AR camera feed.
 *
 * Production: wrap with ViroARScene / ViroARImageMarker from
 * @viro-community/react-viro. For Jest and Storybook, the component
 * returns a plain data object.
 */

import React, { useMemo } from 'react';
import type { InsightLPRResult } from '../../../../shared/src/types/nvin';
import { alertLevelColor, formatConfidence } from '../../../../shared/src/utils/plateUtils';

export interface ARPlateOverlayProps {
  result: InsightLPRResult;
  showScores?: boolean;
  showAction?: boolean;
  animated?: boolean;
}

const ACTION_LABELS: Record<string, string> = {
  NO_ACTION: '',
  MONITOR: 'MONITORING',
  ALERT: '⚠ ALERT',
  IMMEDIATE_RESPONSE: '🚨 RESPOND NOW',
  UPLOAD_EVIDENCE: '⬆ UPLOAD',
  TRIGGER_DTA: '💰 DTA PAYOUT',
};

interface OverlayData {
  plateText: string;
  confidenceLabel: string;
  alertColor: string;
  alertLevel: string;
  actionLabel: string;
  kdaScore: string;
  nadeScore: string;
  gieRisk: string;
  bneIntent: string;
  boundingBox: InsightLPRResult['detection']['boundingBox'];
  isHotlist: boolean;
}

export const ARPlateOverlay: React.FC<ARPlateOverlayProps> = ({
  result,
  showScores = true,
  showAction = true,
}) => {
  const overlay: OverlayData = useMemo(() => ({
    plateText: result.detection.plateText,
    confidenceLabel: formatConfidence(result.detection.confidence),
    alertColor: alertLevelColor(result.alertLevel),
    alertLevel: result.alertLevel,
    actionLabel: showAction ? (ACTION_LABELS[result.recommendedAction] ?? '') : '',
    kdaScore: showScores ? `KDA ${(result.kdaUnified * 100).toFixed(0)}` : '',
    nadeScore: showScores ? `NADE ${(result.nadeScore * 100).toFixed(0)}` : '',
    gieRisk: showScores ? `GIE ${(result.gieRisk * 100).toFixed(0)}` : '',
    bneIntent: showScores ? `BNE ${(result.bneIntent * 100).toFixed(0)}` : '',
    boundingBox: result.detection.boundingBox,
    isHotlist: result.hotlistMatch,
  }), [result, showScores, showAction]);

  // ─── Viro AR (production) ──────────────────────────────────────────
  // import { ViroARScene, ViroText, ViroBox, ViroMaterials } from '@viro-community/react-viro';
  // ViroMaterials.createMaterials({
  //   plateBorder: { diffuseColor: overlay.alertColor },
  // });
  // return (
  //   <ViroARScene>
  //     <ViroBox
  //       position={[bb.x, bb.y, -1]}
  //       scale={[bb.width, bb.height, 0.005]}
  //       materials={['plateBorder']}
  //       animation={{ name: overlay.isHotlist ? 'pulse' : 'none', run: true, loop: true }}
  //     />
  //     <ViroText text={overlay.plateText}  position={[bb.x, bb.y - 0.08, -1]} color={overlay.alertColor} />
  //     <ViroText text={overlay.confidenceLabel}  ... />
  //     {overlay.actionLabel && <ViroText text={overlay.actionLabel} color="#FF4444" />}
  //     {overlay.kdaScore && <ViroText text={overlay.kdaScore} ... />}
  //   </ViroARScene>
  // );

  return overlay as unknown as React.ReactElement;
};

export default ARPlateOverlay;
