import type {
  CategoryBreakdownItem,
  ExpenseCategory,
  MemberBalance,
  SettlementTransfer,
} from '../types/domain.js';

export interface BalanceMemberInput {
  userId: string;
  name: string;
  email: string;
  upiId?: string;
}

export interface BalanceExpenseInput {
  paidByUserId: string;
  amountPaise: number;
  category?: ExpenseCategory;
  splits: Array<{ userId: string; amountPaise: number }>;
}

export interface BalanceSettlementInput {
  fromUserId: string;
  toUserId: string;
  amountPaise: number;
}

/**
 * Computes each member's running totals and net balance inside a group.
 * Sign convention:
 *   netBalancePaise = (paidPaise - owedPaise) + settledOutPaise - settledInPaise
 * Positive means others owe this member; negative means this member owes others.
 */
export function computeGroupBalances(
  members: BalanceMemberInput[],
  expenses: BalanceExpenseInput[],
  settlements: BalanceSettlementInput[],
): MemberBalance[] {
  const byUser = new Map<string, MemberBalance>();

  for (const member of members) {
    byUser.set(member.userId, {
      userId: member.userId,
      name: member.name,
      email: member.email,
      upiId: member.upiId ?? '',
      paidPaise: 0,
      owedPaise: 0,
      settledOutPaise: 0,
      settledInPaise: 0,
      netBalancePaise: 0,
    });
  }

  for (const expense of expenses) {
    const payer = byUser.get(expense.paidByUserId);
    if (payer) {
      payer.paidPaise += expense.amountPaise;
    }
    for (const split of expense.splits) {
      const participant = byUser.get(split.userId);
      if (participant) {
        participant.owedPaise += split.amountPaise;
      }
    }
  }

  for (const settlement of settlements) {
    const sender = byUser.get(settlement.fromUserId);
    const receiver = byUser.get(settlement.toUserId);
    if (sender) {
      sender.settledOutPaise += settlement.amountPaise;
    }
    if (receiver) {
      receiver.settledInPaise += settlement.amountPaise;
    }
  }

  const results: MemberBalance[] = [];
  for (const entry of byUser.values()) {
    entry.netBalancePaise =
      entry.paidPaise - entry.owedPaise + entry.settledOutPaise - entry.settledInPaise;
    results.push(entry);
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Computes direct pairwise debts WITHOUT global debt simplification.
 * Used to visually prove how many transfers the greedy optimizer eliminates.
 */
export function computeRawTransfers(
  members: BalanceMemberInput[],
  expenses: BalanceExpenseInput[],
  settlements: BalanceSettlementInput[],
): SettlementTransfer[] {
  const memberById = new Map(members.map((m) => [m.userId, m]));
  // Positive value for key "A|B" (where A < B lexicographically) means A owes B.
  const pairwise = new Map<string, number>();

  const addDebt = (fromUserId: string, toUserId: string, amountPaise: number) => {
    if (fromUserId === toUserId || amountPaise === 0) return;
    const [a, b] = fromUserId < toUserId ? [fromUserId, toUserId] : [toUserId, fromUserId];
    const key = `${a}|${b}`;
    const delta = fromUserId === a ? amountPaise : -amountPaise;
    pairwise.set(key, (pairwise.get(key) ?? 0) + delta);
  };

  for (const expense of expenses) {
    for (const split of expense.splits) {
      if (split.userId !== expense.paidByUserId) {
        addDebt(split.userId, expense.paidByUserId, split.amountPaise);
      }
    }
  }

  for (const settlement of settlements) {
    // A settlement from X to Y reduces X's debt to Y.
    addDebt(settlement.toUserId, settlement.fromUserId, settlement.amountPaise);
  }

  const transfers: SettlementTransfer[] = [];
  for (const [key, value] of pairwise.entries()) {
    if (value === 0) continue;
    const [a, b] = key.split('|');
    if (!a || !b) continue;
    const fromUserId = value > 0 ? a : b;
    const toUserId = value > 0 ? b : a;
    const fromMember = memberById.get(fromUserId);
    const toMember = memberById.get(toUserId);
    if (!fromMember || !toMember) continue;

    transfers.push({
      fromUserId,
      fromName: fromMember.name,
      toUserId,
      toName: toMember.name,
      ...(toMember.upiId ? { toUpiId: toMember.upiId } : {}),
      amountPaise: Math.abs(value),
    });
  }

  return transfers.sort((a, b) => b.amountPaise - a.amountPaise);
}

/**
 * Greedy min-cash-flow settlement optimizer.
 * Pairs the largest creditor with the largest debtor repeatedly so the total
 * number of transfers needed to settle all balances is minimized.
 */
export function optimizeSettlements(balances: MemberBalance[]): SettlementTransfer[] {
  const creditors: Array<{ userId: string; name: string; upiId: string; amount: number }> = [];
  const debtors: Array<{ userId: string; name: string; amount: number }> = [];

  for (const b of balances) {
    if (b.netBalancePaise > 0) {
      creditors.push({
        userId: b.userId,
        name: b.name,
        upiId: b.upiId,
        amount: b.netBalancePaise,
      });
    } else if (b.netBalancePaise < 0) {
      debtors.push({ userId: b.userId, name: b.name, amount: Math.abs(b.netBalancePaise) });
    }
  }

  const transfers: SettlementTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));
    debtors.sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

    const creditor = creditors[0];
    const debtor = debtors[0];
    if (!creditor || !debtor) break;

    const settled = Math.min(creditor.amount, debtor.amount);
    if (settled > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        fromName: debtor.name,
        toUserId: creditor.userId,
        toName: creditor.name,
        ...(creditor.upiId ? { toUpiId: creditor.upiId } : {}),
        amountPaise: settled,
      });
    }

    creditor.amount -= settled;
    debtor.amount -= settled;

    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }

  return transfers;
}

export function computeCategoryBreakdown(
  expenses: Array<{ category: ExpenseCategory; amountPaise: number }>,
): CategoryBreakdownItem[] {
  const total = expenses.reduce((sum, e) => sum + e.amountPaise, 0);
  if (total <= 0) return [];

  const grouped = new Map<ExpenseCategory, { amountPaise: number; count: number }>();
  for (const exp of expenses) {
    const prev = grouped.get(exp.category) ?? { amountPaise: 0, count: 0 };
    prev.amountPaise += exp.amountPaise;
    prev.count += 1;
    grouped.set(exp.category, prev);
  }

  return [...grouped.entries()]
    .map(([category, stats]) => ({
      category,
      amountPaise: stats.amountPaise,
      count: stats.count,
      percentage: Math.round((stats.amountPaise / total) * 1000) / 10,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise);
}
