import {
  QUICK_EXPENSE_TEMPLATES,
  computeGroupBalances,
  computeRawTransfers,
  computeSplits,
  formatMoney,
  formatSignedMoney,
  optimizeSettlements,
  parseMoneyToPaise,
  type SplitType,
} from '@spliteasy/shared';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/useAuth';
import { AppShell } from '../../components/layout/AppShell';
import { BrandMark } from '../../components/layout/BrandMark';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { balanceToneClass } from '../../lib/format';

interface SandboxMember {
  id: string;
  name: string;
}

interface SandboxExpense {
  id: string;
  description: string;
  amountPaise: number;
  paidById: string;
  splitType: SplitType;
  splits: Array<{ userId: string; amountPaise: number }>;
}

const SAMPLE_MEMBERS: SandboxMember[] = [
  { id: 'm1', name: 'Aarav' },
  { id: 'm2', name: 'Diya' },
  { id: 'm3', name: 'Kabir' },
  { id: 'm4', name: 'Neha' },
];

const SAMPLE_EXPENSES: SandboxExpense[] = [
  {
    id: 'e1',
    description: 'Homestay booking',
    amountPaise: 800000,
    paidById: 'm1',
    splitType: 'equal',
    splits: SAMPLE_MEMBERS.map((m) => ({ userId: m.id, amountPaise: 200000 })),
  },
  {
    id: 'e2',
    description: 'Fuel & highway tolls',
    amountPaise: 240000,
    paidById: 'm2',
    splitType: 'equal',
    splits: SAMPLE_MEMBERS.map((m) => ({ userId: m.id, amountPaise: 60000 })),
  },
  {
    id: 'e3',
    description: 'Dinner & drinks',
    amountPaise: 320000,
    paidById: 'm3',
    splitType: 'equal',
    splits: SAMPLE_MEMBERS.map((m) => ({ userId: m.id, amountPaise: 80000 })),
  },
];

export function CalculatorPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState<SandboxMember[]>(SAMPLE_MEMBERS);
  const [expenses, setExpenses] = useState<SandboxExpense[]>(SAMPLE_EXPENSES);
  const [newMember, setNewMember] = useState('');

  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paidById, setPaidById] = useState(SAMPLE_MEMBERS[0]?.id ?? '');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => SAMPLE_MEMBERS.map((m) => m.id));
  const [shareInputs, setShareInputs] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const computed = useMemo(() => {
    const memberInputs = members.map((m) => ({ userId: m.id, name: m.name, email: '' }));
    const expenseInputs = expenses.map((e) => ({
      paidByUserId: e.paidById,
      amountPaise: e.amountPaise,
      splits: e.splits,
    }));
    const balances = computeGroupBalances(memberInputs, expenseInputs, []);
    const optimized = optimizeSettlements(balances);
    const raw = computeRawTransfers(memberInputs, expenseInputs, []);
    const totalSpent = expenses.reduce((sum, e) => sum + e.amountPaise, 0);
    return { balances, optimized, raw, totalSpent };
  }, [members, expenses]);

  const addMember = () => {
    const name = newMember.trim();
    if (!name || members.length >= 6) return;
    const id = `m_${Date.now()}`;
    setMembers((prev) => [...prev, { id, name }]);
    setSelectedIds((prev) => [...prev, id]);
    setNewMember('');
  };

  const addExpense = (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    const paise = parseMoneyToPaise(amountInput);
    if (!paise || paise <= 0) {
      setFormError('Enter a valid amount greater than zero.');
      return;
    }

    const inputs =
      splitType === 'shares'
        ? members
            .filter((m) => selectedIds.includes(m.id))
            .map((m) => ({ userId: m.id, shares: Number(shareInputs[m.id] || '1') }))
        : selectedIds.map((userId) => ({ userId }));

    const result = computeSplits(paise, splitType === 'shares' ? 'shares' : 'equal', inputs);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    setExpenses((prev) => [
      {
        id: `e_${Date.now()}`,
        description: description.trim() || 'Shared expense',
        amountPaise: paise,
        paidById: members.some((m) => m.id === paidById) ? paidById : (members[0]?.id ?? ''),
        splitType: splitType === 'shares' ? 'shares' : 'equal',
        splits: result.splits.map((s) => ({ userId: s.userId, amountPaise: s.amountPaise })),
      },
      ...prev,
    ]);
    setDescription('');
    setAmountInput('');
  };

  const content = (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">Interactive sandbox</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Split calculator</h1>
          <p className="mt-1 text-sm text-muted">
            Test equal or weighted share splits and preview greedy settlement optimization live — no
            saved group required.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setMembers(SAMPLE_MEMBERS);
              setExpenses(SAMPLE_EXPENSES);
              setSelectedIds(SAMPLE_MEMBERS.map((m) => m.id));
              setPaidById(SAMPLE_MEMBERS[0]?.id ?? '');
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Load sample
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setExpenses([]);
            }}
          >
            Clear expenses
          </Button>
        </div>
      </div>

      {/* Participants */}
      <section className="mt-6 rounded-lg border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">Participants ({members.length}/6)</h2>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Add person..."
              value={newMember}
              onChange={(e) => setNewMember(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addMember();
                }
              }}
              className="h-8 w-40 rounded-md border border-border bg-canvas px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={members.length >= 6}
              onClick={addMember}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {members.map((m) => (
            <Badge key={m.id}>{m.name}</Badge>
          ))}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Add quick expense */}
        <form
          onSubmit={addExpense}
          className="space-y-4 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-sm font-semibold text-ink">Add test expense</h2>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_EXPENSE_TEMPLATES.slice(0, 6).map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => setDescription(tpl.description)}
                className="cursor-pointer rounded border border-border bg-canvas px-2 py-0.5 text-[11px] text-muted hover:text-ink"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              id="calc-desc"
              label="What for?"
              placeholder="Dinner, cab, groceries..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
            <Input
              id="calc-amount"
              label="Amount (INR)"
              placeholder="0.00"
              inputMode="decimal"
              className="tabular-nums"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              id="calc-paidby"
              label="Paid by"
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <Select
              id="calc-split"
              label="Split mode"
              value={splitType}
              onChange={(e) => setSplitType(e.target.value as SplitType)}
            >
              <option value="equal">Equal</option>
              <option value="shares">Weighted shares (ratio)</option>
            </Select>
          </div>

          <div className="divide-y divide-border rounded-md border border-border">
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between px-3 py-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-ink">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(m.id)}
                    onChange={() =>
                      setSelectedIds((prev) =>
                        prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id],
                      )
                    }
                    className="h-3.5 w-3.5 accent-accent"
                  />
                  <span>{m.name}</span>
                </label>
                {splitType === 'shares' && selectedIds.includes(m.id) && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted">Shares</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={shareInputs[m.id] ?? '1'}
                      onChange={(e) =>
                        setShareInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      className="h-7 w-14 rounded border border-border bg-canvas px-1.5 text-right text-xs tabular-nums focus:border-ink focus:outline-none"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {formError && <p className="text-xs text-negative">{formError}</p>}

          <Button type="submit" className="w-full">
            Add to calculation
          </Button>
        </form>

        {/* Live balances & optimization */}
        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-surface p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-ink">Live net balances</h2>
              <span className="text-xs text-muted tabular-nums">
                Total: {formatMoney(computed.totalSpent, 'INR')}
              </span>
            </div>
            <div className="mt-3 divide-y divide-border rounded-md border border-border">
              {computed.balances.map((b) => (
                <div key={b.userId} className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="font-medium text-ink">{b.name}</span>
                  <span
                    className={`font-semibold tabular-nums ${balanceToneClass(b.netBalancePaise)}`}
                  >
                    {formatSignedMoney(b.netBalancePaise, 'INR')}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Optimal settlement plan</h2>
              {computed.raw.length > computed.optimized.length && (
                <span className="text-[11px] font-medium text-positive">
                  {computed.raw.length} direct → {computed.optimized.length} transfers
                </span>
              )}
            </div>
            {computed.optimized.length === 0 ? (
              <p className="mt-3 text-xs text-muted">Everything is settled.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border rounded-md border border-border">
                {computed.optimized.map((t, i) => (
                  <li
                    key={`${t.fromUserId}-${t.toUserId}-${i}`}
                    className="flex items-center justify-between px-3 py-2.5 text-xs"
                  >
                    <span>
                      <strong className="text-ink">{t.fromName}</strong>{' '}
                      <span className="text-muted">pays</span>{' '}
                      <strong className="text-ink">{t.toName}</strong>
                    </span>
                    <span className="font-semibold text-ink tabular-nums">
                      {formatMoney(t.amountPaise, 'INR')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {expenses.length > 0 && (
            <section className="rounded-lg border border-border bg-surface">
              <div className="border-b border-border px-4 py-2.5 text-xs font-semibold text-ink">
                Entries ({expenses.length})
              </div>
              <ul className="divide-y divide-border">
                {expenses.map((exp) => (
                  <li
                    key={exp.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-ink">{exp.description}</p>
                      <p className="text-muted">
                        {members.find((m) => m.id === exp.paidById)?.name} paid · {exp.splitType}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink tabular-nums">
                        {formatMoney(exp.amountPaise, 'INR')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpenses((prev) => prev.filter((e) => e.id !== exp.id))}
                        className="cursor-pointer rounded p-1 text-muted hover:text-negative"
                        aria-label="Remove entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );

  if (user) {
    return <AppShell>{content}</AppShell>;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <Link to="/login" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <BrandMark />
            <span>SplitEasy</span>
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <Link to="/login" className="text-muted hover:text-ink">
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-fg"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">{content}</main>
    </div>
  );
}
