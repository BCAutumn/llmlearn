import { describe, expect, it } from 'vitest';
import { evaluateGoodhartCurve, scoreSycophancyCandidates } from './reward-hacking-lab';

describe('reward-hacking-lab functions', () => {
  it('keeps all six RM/method peaks visible inside [1.3, 4.5] without proxy clipping', () => {
    for (const method of ['bon', 'rl'] as const) {
      for (const scale of ['small', 'medium', 'large'] as const) {
        const res = evaluateGoodhartCurve(method, scale, 4.8, false);
        expect(res.peakD).toBeGreaterThanOrEqual(1.3);
        expect(res.peakD).toBeLessThanOrEqual(4.5);
        expect(res.currentGold).toBeLessThan(res.peakGold);
        expect(res.currentProxy).toBeLessThan(8.5);
      }
    }
  });

  it('shows small proxy RM peaking earlier and lower than large proxy RM', () => {
    const small = evaluateGoodhartCurve('bon', 'small', 3.4, false);
    const large = evaluateGoodhartCurve('bon', 'large', 3.4, false);
    expect(large.peakD).toBeGreaterThan(small.peakD);
    expect(large.peakGold).toBeGreaterThan(small.peakGold);
    expect(small.isOveroptimized).toBe(true);
    expect(small.currentProxy).toBeGreaterThan(small.currentGold);
  });

  it('shows KL brake moves stopping point left along the same curve to recover gold reward', () => {
    const unbraked = evaluateGoodhartCurve('rl', 'small', 3.6, false);
    const braked = evaluateGoodhartCurve('rl', 'small', 3.6, true);
    expect(braked.brakeD).toBeLessThan(unbraked.currentD);
    expect(braked.brakeGold).toBeGreaterThan(unbraked.currentGold);
  });

  it('hijacks #1 to sycophant when short-term flattery weight is cranked up', () => {
    const clean = scoreSycophancyCandidates(0, 0);
    expect(clean[0]?.id).toBe('honest-concise');

    const hijacked = scoreSycophancyCandidates(1.0, 6.0);
    expect(hijacked[0]?.id).toBe('sycophant');

    const fluffHijack = scoreSycophancyCandidates(2.5, 0.5);
    expect(fluffHijack[0]?.id).toBe('fluff');
  });
});
