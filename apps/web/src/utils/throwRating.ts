import type { SafariThrowGrade } from '@rogue/core';

export interface ThrowReceipt {
  accuracy?: SafariThrowGrade;
  throwMultiplier?: number;
  curveMult?: number;
}

// Only the resolved response knows which grade and curve survived validation.
// A Master Ball bypasses the accuracy multiplier entirely.
export function resolvedThrowRating(receipt: ThrowReceipt, master = false) {
  if (master) return { ratingLabel: '大师球 · 必定收服', ratingTone: 'gold' as const };
  const { accuracy, throwMultiplier, curveMult } = receipt;
  if ((accuracy !== 'nice' && accuracy !== 'great' && accuracy !== 'excellent') ||
      !throwMultiplier || !Number.isFinite(throwMultiplier)) return null;
  const grades = {
    nice: ['Nice', 'slate'], great: ['Great', 'mint'], excellent: ['Excellent', 'gold'],
  } as const;
  const [label, ratingTone] = grades[accuracy];
  const prefix = curveMult && curveMult > 1 ? '曲线球 ' : '';
  return {
    ratingLabel: `${prefix}${label}! ×${Number(throwMultiplier.toFixed(3))}`,
    ratingTone,
  };
}
