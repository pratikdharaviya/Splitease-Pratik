import type { ExpenseSplitInput, SplitType } from '../types/domain.js';

export interface ComputedSplit {
  userId: string;
  amountPaise: number;
  percentage?: number;
  shares?: number;
}

export type SplitComputationResult =
  { ok: true; splits: ComputedSplit[] } | { ok: false; error: string };

const BPS_TOTAL = 10_000; // 100.00% expressed in basis points (integer hundredths of a percent)

function percentageToBps(percentage: number): number | null {
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    return null;
  }
  const bps = Math.round(percentage * 100);
  if (Math.abs(percentage * 100 - bps) > 1e-6) {
    return null;
  }
  return bps;
}

/**
 * Computes and strictly validates expense splits in integer minor units (paise/cents).
 * Supports equal, exact, percentage, and weighted shares splits.
 * Guarantees that the sum of all returned amountPaise values equals totalPaise exactly.
 */
export function computeSplits(
  totalPaise: number,
  splitType: SplitType,
  inputs: ExpenseSplitInput[],
): SplitComputationResult {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    return { ok: false, error: 'Expense amount must be greater than zero.' };
  }

  if (inputs.length === 0) {
    return { ok: false, error: 'Select at least one participant for the split.' };
  }

  const seen = new Set<string>();
  for (const item of inputs) {
    if (!item.userId) {
      return { ok: false, error: 'Each split entry must specify a valid member.' };
    }
    if (seen.has(item.userId)) {
      return { ok: false, error: 'Duplicate member found in split entries.' };
    }
    seen.add(item.userId);
  }

  if (splitType === 'equal') {
    const count = inputs.length;
    const base = Math.floor(totalPaise / count);
    let remainder = totalPaise - base * count;

    const splits: ComputedSplit[] = inputs.map((item) => {
      const bonus = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      return {
        userId: item.userId,
        amountPaise: base + bonus,
      };
    });

    return { ok: true, splits };
  }

  if (splitType === 'exact') {
    const splits: ComputedSplit[] = [];
    let sum = 0;

    for (const item of inputs) {
      const amount = item.amountPaise;
      if (amount === undefined || !Number.isSafeInteger(amount) || amount < 0) {
        return { ok: false, error: 'Exact split amounts must be non-negative values.' };
      }
      sum += amount;
      splits.push({ userId: item.userId, amountPaise: amount });
    }

    if (sum !== totalPaise) {
      const diff = totalPaise - sum;
      return {
        ok: false,
        error:
          diff > 0
            ? `Exact split is short by ${(diff / 100).toFixed(2)}.`
            : `Exact split exceeds total by ${(Math.abs(diff) / 100).toFixed(2)}.`,
      };
    }

    const filtered = splits.filter((s) => s.amountPaise > 0);
    if (filtered.length === 0) {
      return { ok: false, error: 'At least one member must have a share greater than zero.' };
    }

    return { ok: true, splits: filtered };
  }

  if (splitType === 'shares') {
    const parsedShares: Array<{ userId: string; shares: number }> = [];
    let totalShares = 0;

    for (const item of inputs) {
      const weight = item.shares;
      if (weight === undefined || !Number.isInteger(weight) || weight < 0 || weight > 1000) {
        return {
          ok: false,
          error: 'Shares must be whole numbers between 0 and 1000.',
        };
      }
      totalShares += weight;
      parsedShares.push({ userId: item.userId, shares: weight });
    }

    if (totalShares <= 0) {
      return { ok: false, error: 'Total shares must be greater than zero.' };
    }

    const totalBig = BigInt(totalPaise);
    const totalSharesBig = BigInt(totalShares);

    const allocations = parsedShares.map((item, index) => {
      const numerator = totalBig * BigInt(item.shares);
      const base = Number(numerator / totalSharesBig);
      const rem = Number(numerator % totalSharesBig);
      return { index, userId: item.userId, shares: item.shares, base, rem };
    });

    const baseSum = allocations.reduce((acc, row) => acc + row.base, 0);
    let remainingPaise = totalPaise - baseSum;

    const byRemainder = [...allocations].sort((a, b) => b.rem - a.rem || a.index - b.index);
    for (let i = 0; i < byRemainder.length && remainingPaise > 0; i += 1) {
      const row = byRemainder[i];
      if (row) {
        row.base += 1;
        remainingPaise -= 1;
      }
    }

    const splits: ComputedSplit[] = allocations
      .filter((row) => row.shares > 0)
      .map((row) => ({
        userId: row.userId,
        amountPaise: row.base,
        shares: row.shares,
      }));

    return { ok: true, splits };
  }

  // percentage split using integer basis points + largest-remainder method
  const parsed: Array<{ userId: string; bps: number; percentage: number }> = [];
  let totalBps = 0;

  for (const item of inputs) {
    if (item.percentage === undefined) {
      return { ok: false, error: 'Each member needs a percentage value.' };
    }
    const bps = percentageToBps(item.percentage);
    if (bps === null) {
      return {
        ok: false,
        error: 'Percentages must be between 0 and 100 with at most 2 decimal places.',
      };
    }
    totalBps += bps;
    parsed.push({ userId: item.userId, bps, percentage: bps / 100 });
  }

  if (totalBps !== BPS_TOTAL) {
    return {
      ok: false,
      error: `Percentages must add up to 100%. Currently ${(totalBps / 100).toFixed(2)}%.`,
    };
  }

  // Calculate base allocations using BigInt to prevent any overflow on large amounts
  const totalBig = BigInt(totalPaise);
  const bpsTotalBig = BigInt(BPS_TOTAL);

  const allocations = parsed.map((item, index) => {
    const numerator = totalBig * BigInt(item.bps);
    const base = Number(numerator / bpsTotalBig);
    const rem = Number(numerator % bpsTotalBig);
    return { index, userId: item.userId, percentage: item.percentage, base, rem };
  });

  const baseSum = allocations.reduce((acc, row) => acc + row.base, 0);
  let remainingPaise = totalPaise - baseSum;

  const byRemainder = [...allocations].sort((a, b) => b.rem - a.rem || a.index - b.index);
  for (let i = 0; i < byRemainder.length && remainingPaise > 0; i += 1) {
    const row = byRemainder[i];
    if (row) {
      row.base += 1;
      remainingPaise -= 1;
    }
  }

  const splits: ComputedSplit[] = allocations
    .filter((row) => row.base > 0 || row.percentage > 0)
    .map((row) => ({
      userId: row.userId,
      amountPaise: row.base,
      percentage: row.percentage,
    }));

  return { ok: true, splits };
}
