/**
 * useInspectionReport — Generate session summary reports
 */

import { useMemo } from 'react';
import type { InspectionSession, InspectionReport, AlertLevel } from '../../../../shared/src/types/nvin';

const ALERT_THRESHOLD: Record<AlertLevel, boolean> = {
  GREEN: false,
  YELLOW: false,
  ORANGE: true,
  RED: true,
};

export function useInspectionReport(
  session: InspectionSession | null
): InspectionReport | null {
  return useMemo(() => {
    if (!session) return null;

    const hotlistMatches = session.results.filter(r => r.hotlistMatch).length;
    const highRiskCount = session.results.filter(
      r => ALERT_THRESHOLD[r.alertLevel]
    ).length;
    const dtaTriggered = session.results.filter(
      r => r.recommendedAction === 'TRIGGER_DTA'
    ).length;

    return {
      session,
      totalScanned: session.detections.length,
      hotlistMatches,
      highRiskCount,
      dtaTriggered,
      generatedAt: Date.now(),
      exportFormat: 'JSON',
    };
  }, [session]);
}
