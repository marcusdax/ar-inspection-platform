/**
 * LPR API Routes for AR Inspection Platform
 *
 * POST /v1/sessions             — Create inspection session
 * POST /v1/sessions/:id/detect  — Submit plate detection
 * POST /v1/sessions/:id/close   — Close session and get Merkle-attested report
 * GET  /v1/sessions/:id         — Get session state
 * POST /v1/hotlist/check        — Check if plate is on hotlist
 * POST /v1/hotlist/register     — Add plate to hotlist
 */

import { Router, type Request, type Response } from 'express';
import { insightLPRService } from '../services/InsightLPRService';

export async function createSession(req: Request, res: Response): Promise<void> {
  const { inspector_id, location } = req.body as Record<string, unknown>;
  if (!inspector_id || !location) {
    res.status(400).json({ error: 'inspector_id and location are required' });
    return;
  }
  const session = insightLPRService.createSession(
    inspector_id as string,
    location as { lat: number; lon: number }
  );
  res.status(201).json(session);
}

export async function analyzeDetection(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { detection, location } = req.body as Record<string, unknown>;

  if (!detection || !location) {
    res.status(400).json({ error: 'detection and location are required' });
    return;
  }

  try {
    const result = await insightLPRService.analyzeDetection(
      id,
      detection as import('../../../shared/src/types/nvin').PlateDetection,
      location as import('../../../shared/src/types/nvin').GeoPoint
    );
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Analysis failed';
    res.status(message.includes('not found') ? 404 : 500).json({ error: message });
  }
}

export async function closeSession(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  try {
    const report = insightLPRService.closeSession(id);
    res.json(report);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Session not found' });
  }
}

export async function getSession(req: Request, res: Response): Promise<void> {
  const session = insightLPRService.getSession(req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  res.json(session);
}

export async function checkHotlist(req: Request, res: Response): Promise<void> {
  const { plate_text } = req.body as Record<string, unknown>;
  if (!plate_text) {
    res.status(400).json({ error: 'plate_text is required' });
    return;
  }
  const result = await insightLPRService.checkHotlist(plate_text as string);
  res.json(result);
}

export async function registerHotlist(req: Request, res: Response): Promise<void> {
  const { plate_text } = req.body as Record<string, unknown>;
  if (!plate_text) {
    res.status(400).json({ error: 'plate_text is required' });
    return;
  }
  const plateHash = insightLPRService.registerHotlistPlate(plate_text as string);
  res.status(201).json({ registered: true, plateHash });
}

export const lprRouter = Router();
lprRouter.post('/sessions', createSession);
lprRouter.post('/sessions/:id/detect', analyzeDetection);
lprRouter.post('/sessions/:id/close', closeSession);
lprRouter.get('/sessions/:id', getSession);
lprRouter.post('/hotlist/check', checkHotlist);
lprRouter.post('/hotlist/register', registerHotlist);
