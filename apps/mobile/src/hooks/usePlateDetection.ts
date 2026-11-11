/**
 * usePlateDetection — React hook for AR plate scanning with InsightLPR
 * Manages an active InsightLPR session and exposes per-frame detection results.
 */

import { useState, useCallback, useRef } from 'react';
import type {
  PlateDetection,
  InsightLPRResult,
  InspectionSession,
  GeoPoint,
} from '../../../../shared/src/types/nvin';
import { insightLPRBridge } from '../services/InsightLPRBridge';

export interface UsePlateDetectionReturn {
  session: InspectionSession | null;
  lastResult: InsightLPRResult | null;
  hotlistMatches: InsightLPRResult[];
  isAnalysing: boolean;
  startSession: (inspectorId: string, location: GeoPoint) => void;
  submitDetection: (detection: PlateDetection, location: GeoPoint) => Promise<InsightLPRResult | null>;
  endSession: (status?: 'PAUSED' | 'COMPLETED') => InspectionSession | null;
}

export function usePlateDetection(): UsePlateDetectionReturn {
  const [session, setSession] = useState<InspectionSession | null>(null);
  const [lastResult, setLastResult] = useState<InsightLPRResult | null>(null);
  const [hotlistMatches, setHotlistMatches] = useState<InsightLPRResult[]>([]);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const analysingRef = useRef(false);

  const startSession = useCallback((inspectorId: string, location: GeoPoint) => {
    const s = insightLPRBridge.startSession(inspectorId, location);
    setSession(s);
    setHotlistMatches([]);
    setLastResult(null);
  }, []);

  const submitDetection = useCallback(async (
    detection: PlateDetection,
    location: GeoPoint
  ): Promise<InsightLPRResult | null> => {
    if (analysingRef.current) return null;
    analysingRef.current = true;
    setIsAnalysing(true);

    try {
      const result = await insightLPRBridge.submitDetection(detection, location);
      if (result) {
        setLastResult(result);
        setSession(insightLPRBridge.session);
        if (result.hotlistMatch) {
          setHotlistMatches(prev => [result, ...prev]);
        }
      }
      return result;
    } finally {
      analysingRef.current = false;
      setIsAnalysing(false);
    }
  }, []);

  const endSession = useCallback((status: 'PAUSED' | 'COMPLETED' = 'COMPLETED') => {
    const completed = insightLPRBridge.endSession(status);
    setSession(insightLPRBridge.session);
    return completed;
  }, []);

  return { session, lastResult, hotlistMatches, isAnalysing, startSession, submitDetection, endSession };
}
