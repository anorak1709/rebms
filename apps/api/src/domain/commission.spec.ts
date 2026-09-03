import { describe, expect, it } from 'vitest';
import {
  applicableBand,
  CommissionError,
  commissionFor,
  computeCommission,
  splitCommission,
  toPaise,
  toRupees,
  type CommissionBand,
} from './commission';

/** 2% below ₹50L, 1.5% from ₹50L to ₹2Cr, 1% above. Bounds in paise. */
const BANDS: CommissionBand[] = [
  { minValue: 0, maxValue: 500_000_000, rateBasisPoints: 200 },
  { minValue: 500_000_000, maxValue: 2_000_000_000, rateBasisPoints: 150 },
  { minValue: 2_000_000_000, maxValue: null, rateBasisPoints: 100 },
];

describe('applicableBand', () => {
  it('picks the band containing the value', () => {
    expect(applicableBand(BANDS, 100_000_000)?.rateBasisPoints).toBe(200);
    expect(applicableBand(BANDS, 900_000_000)?.rateBasisPoints).toBe(150);
    expect(applicableBand(BANDS, 5_000_000_000)?.rateBasisPoints).toBe(100);
  });

  it('treats the lower bound as inclusive and the upper as exclusive', () => {
    expect(applicableBand(BANDS, 500_000_000)?.rateBasisPoints).toBe(150);
    expect(applicableBand(BANDS, 499_999_999)?.rateBasisPoints).toBe(200);
  });

  it('returns nothing when no band covers the value', () => {
    expect(
      applicableBand([{ minValue: 100, maxValue: 200, rateBasisPoints: 100 }], 500),
    ).toBeNull();
  });
});

describe('computeCommission', () => {
  it('applies the band rate to the whole deal value', () => {
    // ₹47,00,000 at 2% = ₹94,000
    expect(computeCommission(BANDS, toPaise('4700000'))).toBe(toPaise('94000'));
  });

  it('uses the higher band rate above the threshold', () => {
    // ₹1,00,00,000 at 1.5% = ₹1,50,000
    expect(computeCommission(BANDS, toPaise('10000000'))).toBe(toPaise('150000'));
  });

  it('rounds to the nearest paisa, half away from zero', () => {
    // 12345 paise at 2.5% = 308.625 paise -> 309
    expect(computeCommission([{ minValue: 0, maxValue: null, rateBasisPoints: 250 }], 12_345)).toBe(
      309,
    );
  });

  it('is exact where floating point would not be', () => {
    // 0.1 + 0.2 territory: 70 paise at 10% is 7, not 7.000000001
    expect(computeCommission([{ minValue: 0, maxValue: null, rateBasisPoints: 1000 }], 70)).toBe(7);
  });

  it('refuses a value no band covers', () => {
    expect(() => computeCommission([], 100)).toThrow(CommissionError);
  });

  it('refuses a non-integer or negative value', () => {
    expect(() => computeCommission(BANDS, 100.5)).toThrow(CommissionError);
    expect(() => computeCommission(BANDS, -100)).toThrow(CommissionError);
  });

  it('computes zero commission on a zero-value deal', () => {
    expect(computeCommission(BANDS, 0)).toBe(0);
  });
});

describe('splitCommission', () => {
  it('splits cleanly when it divides', () => {
    expect(splitCommission(10_000, 70, 30)).toEqual({ total: 10_000, firm: 7_000, broker: 3_000 });
  });

  it('never loses or invents a paisa when it does not divide', () => {
    // 1/3 of 100 paise cannot be split evenly.
    const split = splitCommission(100, 33.33, 66.67);
    expect(split.firm + split.broker).toBe(100);
  });

  it('always adds back to the total, across many awkward amounts', () => {
    for (let total = 0; total < 500; total += 1) {
      for (const firmPct of [33.33, 12.5, 1, 99, 50]) {
        const split = splitCommission(total, firmPct, 100 - firmPct);
        expect(split.firm + split.broker).toBe(total);
        expect(split.firm).toBeGreaterThanOrEqual(0);
        expect(split.broker).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('refuses a non-integer or negative commission', () => {
    expect(() => splitCommission(100.5, 50, 50)).toThrow(CommissionError);
    expect(() => splitCommission(-100, 50, 50)).toThrow(CommissionError);
  });

  it('refuses a split that does not total 100%', () => {
    expect(() => splitCommission(1000, 60, 30)).toThrow(/must total 100/);
  });

  it('refuses a negative share', () => {
    expect(() => splitCommission(1000, 110, -10)).toThrow(CommissionError);
  });

  it('gives everything to one side at the extremes', () => {
    expect(splitCommission(999, 100, 0)).toEqual({ total: 999, firm: 999, broker: 0 });
    expect(splitCommission(999, 0, 100)).toEqual({ total: 999, firm: 0, broker: 999 });
  });
});

describe('commissionFor', () => {
  it('computes and splits in one step', () => {
    // ₹47,00,000 at 2% = ₹94,000; 70/30 = ₹65,800 / ₹28,200
    expect(
      commissionFor(
        { bands: BANDS, firmSharePercent: 70, brokerSharePercent: 30 },
        toPaise('4700000'),
      ),
    ).toEqual({
      total: toPaise('94000'),
      firm: toPaise('65800'),
      broker: toPaise('28200'),
    });
  });
});

describe('toPaise / toRupees', () => {
  it('round-trips exactly', () => {
    for (const rupees of ['0.00', '1.00', '0.01', '4700000.00', '123.45', '999999999.99']) {
      expect(toRupees(toPaise(rupees))).toBe(rupees);
    }
  });

  it('accepts one or two decimal places', () => {
    expect(toPaise('1.5')).toBe(150);
    expect(toPaise('1.50')).toBe(150);
    expect(toPaise('1')).toBe(100);
  });

  it('refuses anything it cannot represent exactly', () => {
    for (const bad of ['1.234', 'abc', '', '1,000', '1.2.3', ' 1.0.0 ']) {
      expect(() => toPaise(bad)).toThrow(CommissionError);
    }
  });

  it('handles negatives, for credit notes', () => {
    expect(toPaise('-12.34')).toBe(-1234);
    expect(toRupees(-1234)).toBe('-12.34');
  });
});
