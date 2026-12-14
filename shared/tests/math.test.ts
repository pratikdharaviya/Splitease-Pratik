import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeCategoryBreakdown,
  computeGroupBalances,
  computeRawTransfers,
  computeSplits,
  formatMoney,
  formatSignedMoney,
  optimizeSettlements,
  paiseToDecimalString,
  parseMoneyToPaise,
  parseNaturalExpense,
} from '../src/index.js';

describe('money helpers', () => {
  it('parses decimal amounts into exact integer paise without float drift', () => {
    assert.equal(parseMoneyToPaise('19.99'), 1999);
    assert.equal(parseMoneyToPaise('100'), 10000);
    assert.equal(parseMoneyToPaise('0.1'), 10);
    assert.equal(parseMoneyToPaise('1234.56'), 123456);
    assert.equal(parseMoneyToPaise(42.5), 4250);
  });

  it('rejects malformed or overly precise money inputs', () => {
    assert.equal(parseMoneyToPaise('-10'), null);
    assert.equal(parseMoneyToPaise('10.123'), null);
    assert.equal(parseMoneyToPaise('abc'), null);
    assert.equal(parseMoneyToPaise(''), null);
  });

  it('formats paise accurately for INR', () => {
    assert.equal(paiseToDecimalString(1050), '10.50');
    assert.equal(paiseToDecimalString(-205), '-2.05');
    assert.equal(formatMoney(125000, 'INR'), '₹1,250.00');
    assert.equal(formatSignedMoney(5000, 'INR'), '+₹50.00');
    assert.equal(formatSignedMoney(-5000, 'INR'), '-₹50.00');
    assert.equal(formatSignedMoney(0, 'INR'), '₹0.00');
  });
});

describe('computeSplits', () => {
  it('splits evenly and distributes remainder paise deterministically', () => {
    const res = computeSplits(10000, 'equal', [{ userId: 'a' }, { userId: 'b' }, { userId: 'c' }]);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.deepEqual(
      res.splits.map((s) => s.amountPaise),
      [3334, 3333, 3333],
    );
    assert.equal(
      res.splits.reduce((sum, s) => sum + s.amountPaise, 0),
      10000,
    );
  });

  it('validates exact splits match total exactly', () => {
    const bad = computeSplits(5000, 'exact', [
      { userId: 'a', amountPaise: 2000 },
      { userId: 'b', amountPaise: 2500 },
    ]);
    assert.equal(bad.ok, false);

    const good = computeSplits(5000, 'exact', [
      { userId: 'a', amountPaise: 2000 },
      { userId: 'b', amountPaise: 3000 },
    ]);
    assert.equal(good.ok, true);
  });

  it('splits percentages with basis points and largest remainder', () => {
    const res = computeSplits(1000, 'percentage', [
      { userId: 'a', percentage: 33.33 },
      { userId: 'b', percentage: 33.33 },
      { userId: 'c', percentage: 33.34 },
    ]);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(
      res.splits.reduce((sum, s) => sum + s.amountPaise, 0),
      1000,
    );
  });

  it('splits weighted shares accurately using largest-remainder distribution', () => {
    const res = computeSplits(10000, 'shares', [
      { userId: 'a', shares: 2 },
      { userId: 'b', shares: 1 },
      { userId: 'c', shares: 1 },
    ]);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.deepEqual(
      res.splits.map((s) => s.amountPaise),
      [5000, 2500, 2500],
    );

    const odd = computeSplits(1000, 'shares', [
      { userId: 'a', shares: 2 },
      { userId: 'b', shares: 1 },
    ]);
    assert.equal(odd.ok, true);
    if (!odd.ok) return;
    assert.equal(
      odd.splits.reduce((s, r) => s + r.amountPaise, 0),
      1000,
    );
  });

  it('rejects duplicate members and percentages not summing to 100', () => {
    const dup = computeSplits(1000, 'equal', [{ userId: 'a' }, { userId: 'a' }]);
    assert.equal(dup.ok, false);

    const pct = computeSplits(1000, 'percentage', [
      { userId: 'a', percentage: 40 },
      { userId: 'b', percentage: 40 },
    ]);
    assert.equal(pct.ok, false);
  });
});

describe('balances, raw transfers, optimization & breakdown', () => {
  const members = [
    { userId: 'u1', name: 'Ananya', email: 'a@test.com', upiId: 'ananya@okicici' },
    { userId: 'u2', name: 'Meera', email: 'm@test.com' },
    { userId: 'u3', name: 'Alex', email: 'alex@test.com' },
  ];

  it('maintains zero-sum invariant across expenses and settlements', () => {
    const expenses = [
      {
        paidByUserId: 'u1',
        amountPaise: 30000,
        category: 'food' as const,
        splits: [
          { userId: 'u1', amountPaise: 10000 },
          { userId: 'u2', amountPaise: 10000 },
          { userId: 'u3', amountPaise: 10000 },
        ],
      },
      {
        paidByUserId: 'u2',
        amountPaise: 15000,
        category: 'travel' as const,
        splits: [
          { userId: 'u1', amountPaise: 5000 },
          { userId: 'u2', amountPaise: 5000 },
          { userId: 'u3', amountPaise: 5000 },
        ],
      },
    ];
    const settlements = [{ fromUserId: 'u3', toUserId: 'u1', amountPaise: 5000 }];

    const balances = computeGroupBalances(members, expenses, settlements);
    assert.equal(
      balances.reduce((sum, b) => sum + b.netBalancePaise, 0),
      0,
    );

    const raw = computeRawTransfers(members, expenses, settlements);
    const optimized = optimizeSettlements(balances);

    assert.ok(raw.length >= optimized.length);
    assert.deepEqual(optimized, [
      {
        fromUserId: 'u3',
        fromName: 'Alex',
        toUserId: 'u1',
        toName: 'Ananya',
        toUpiId: 'ananya@okicici',
        amountPaise: 10000,
      },
    ]);

    const breakdown = computeCategoryBreakdown(expenses);
    assert.equal(breakdown[0]?.category, 'food');
    assert.equal(breakdown[0]?.amountPaise, 30000);
  });

  it('reduces multi-party debt to fewer transfers', () => {
    const expenses = [
      {
        paidByUserId: 'u1',
        amountPaise: 12000,
        splits: [
          { userId: 'u1', amountPaise: 4000 },
          { userId: 'u2', amountPaise: 4000 },
          { userId: 'u3', amountPaise: 4000 },
        ],
      },
      {
        paidByUserId: 'u2',
        amountPaise: 6000,
        splits: [
          { userId: 'u1', amountPaise: 2000 },
          { userId: 'u2', amountPaise: 2000 },
          { userId: 'u3', amountPaise: 2000 },
        ],
      },
    ];

    const raw = computeRawTransfers(members, expenses, []);
    const balances = computeGroupBalances(members, expenses, []);
    const optimized = optimizeSettlements(balances);

    assert.equal(raw.length, 3);
    assert.equal(optimized.length, 1);
    assert.equal(optimized[0]?.amountPaise, 6000);
  });
});

describe('parseNaturalExpense', () => {
  const members = [
    { userId: 'u1', name: 'Ananya Sharma' },
    { userId: 'u2', name: 'Alex Carter' },
    { userId: 'u3', name: 'Rohan Desai' },
  ];

  it('extracts description, amount, category, and payer from natural text', () => {
    const parsed = parseNaturalExpense('Dinner at MTR ₹1,240 paid by Ananya', members, 'u2');
    assert.equal(parsed.amountPaise, 124000);
    assert.equal(parsed.category, 'food');
    assert.equal(parsed.paidByUserId, 'u1');
    assert.equal(parsed.description, 'Dinner at MTR');
    assert.equal(parsed.participantIds.length, 3);
  });

  it('supports paid by me and split with subset', () => {
    const parsed = parseNaturalExpense('Wifi bill 999 paid by me split with Rohan', members, 'u2');
    assert.equal(parsed.amountPaise, 99900);
    assert.equal(parsed.category, 'utilities');
    assert.equal(parsed.paidByUserId, 'u2');
    assert.deepEqual(parsed.participantIds.sort(), ['u2', 'u3']);
  });
});
