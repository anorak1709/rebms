/**
 * FR-11: "Compute brokerage from the applicable slab, split it between firm and
 * broker".
 *
 * Every amount here is an integer number of paise. Money is never a float in
 * this file and never a float on the way in — 0.1 + 0.2 is not 0.3, and a
 * brokerage that is a hundredth of a rupee out is exactly the kind of thing
 * that ends up in the dispute this system exists to settle.
 */
export interface CommissionBand {
  /** Inclusive lower bound, in paise. */
  minValue: number;
  /** Exclusive upper bound, in paise. `null` means "and above". */
  maxValue: number | null;
  /** Percentage, in basis points: 2.5% is 250. */
  rateBasisPoints: number;
}

export interface CommissionSplit {
  total: number;
  firm: number;
  broker: number;
}

export class CommissionError extends Error {}

/**
 * The band whose range contains the deal value.
 *
 * This reads the slab as *banded flat rates* — the applicable band sets one
 * rate for the whole deal value — rather than as progressive tiers where each
 * band taxes only its own slice. The requirement says "the applicable slab",
 * singular, and banded-flat is how brokerage is quoted in Indian practice. The
 * difference is material, so it is stated here rather than left to be inferred
 * from the arithmetic.
 */
export function applicableBand(
  bands: readonly CommissionBand[],
  dealValue: number,
): CommissionBand | null {
  return (
    bands.find(
      (band) => dealValue >= band.minValue && (band.maxValue === null || dealValue < band.maxValue),
    ) ?? null
  );
}

/** Rounds half away from zero, which is what an invoice is expected to do. */
function roundHalfUp(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value));
}

export function computeCommission(bands: readonly CommissionBand[], dealValue: number): number {
  if (!Number.isInteger(dealValue) || dealValue < 0) {
    throw new CommissionError('Deal value must be a non-negative integer number of paise');
  }
  const band = applicableBand(bands, dealValue);
  if (!band) {
    throw new CommissionError(`No commission band covers a deal value of ${dealValue} paise`);
  }
  // basis points: divide by 10,000 to get a fraction.
  return roundHalfUp((dealValue * band.rateBasisPoints) / 10_000);
}

/**
 * Splits a commission between the firm and the broker.
 *
 * The broker's share is the remainder rather than a second rounded percentage,
 * so the two parts always add back to the total exactly. Rounding both
 * independently loses or invents a paisa whenever the split does not divide
 * cleanly — and it does so silently.
 */
export function splitCommission(
  total: number,
  firmSharePercent: number,
  brokerSharePercent: number,
): CommissionSplit {
  if (!Number.isInteger(total) || total < 0) {
    throw new CommissionError('Commission must be a non-negative integer number of paise');
  }
  if (Math.abs(firmSharePercent + brokerSharePercent - 100) > 1e-9) {
    throw new CommissionError(
      `Commission split must total 100%, got ${firmSharePercent} + ${brokerSharePercent}`,
    );
  }
  if (firmSharePercent < 0 || brokerSharePercent < 0) {
    throw new CommissionError('Commission shares cannot be negative');
  }

  const firm = roundHalfUp((total * firmSharePercent) / 100);
  return { total, firm, broker: total - firm };
}

export interface SlabInput {
  bands: readonly CommissionBand[];
  firmSharePercent: number;
  brokerSharePercent: number;
}

/** Everything FR-11 needs for one deal, in one call. */
export function commissionFor(slab: SlabInput, dealValue: number): CommissionSplit {
  return splitCommission(
    computeCommission(slab.bands, dealValue),
    slab.firmSharePercent,
    slab.brokerSharePercent,
  );
}

/** Rupees to paise, refusing anything that is not exact. */
export function toPaise(rupees: string): number {
  if (!/^-?\d+(\.\d{1,2})?$/.test(rupees.trim())) {
    throw new CommissionError(`Not a valid rupee amount: "${rupees}"`);
  }
  const [whole, fraction = ''] = rupees.trim().split('.');
  const sign = whole!.startsWith('-') ? -1 : 1;
  const paise = Number(whole!.replace('-', '')) * 100 + Number(fraction.padEnd(2, '0'));
  return sign * paise;
}

export function toRupees(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const absolute = Math.abs(paise);
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`;
}
