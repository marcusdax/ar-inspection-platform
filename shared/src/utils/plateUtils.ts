/**
 * Plate utility functions shared across AR mobile and backend.
 */

/**
 * Normalise a raw plate string: uppercase, strip non-alphanumeric.
 */
export function normalisePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Validate that a plate string is plausibly a licence plate.
 * Accepts 2–8 alphanumeric characters.
 */
export function isValidPlate(plate: string): boolean {
  const normalised = normalisePlate(plate);
  return /^[A-Z0-9]{2,8}$/.test(normalised);
}

/**
 * Hash a plate string for privacy-safe hotlist lookup.
 * Production: use SubtleCrypto.digest('SHA-256', encoder.encode(plate))
 */
export async function hashPlate(plate: string): Promise<string> {
  const normalised = normalisePlate(plate);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(normalised);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Node.js fallback
  const { createHash } = await import('crypto');
  return createHash('sha256').update(normalised).digest('hex');
}

/**
 * Format a confidence score as a percentage string.
 */
export function formatConfidence(confidence: number): string {
  return `${(confidence * 100).toFixed(0)}%`;
}

/**
 * Map an AlertLevel to a hex colour for UI rendering.
 */
export function alertLevelColor(level: 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED'): string {
  const map = { GREEN: '#22c55e', YELLOW: '#eab308', ORANGE: '#f97316', RED: '#ef4444' };
  return map[level];
}
