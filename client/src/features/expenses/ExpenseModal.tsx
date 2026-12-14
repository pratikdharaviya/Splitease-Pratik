import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  QUICK_EXPENSE_TEMPLATES,
  SPLIT_TYPES,
  computeSplits,
  formatMoney,
  paiseToDecimalString,
  parseMoneyToPaise,
  type CurrencyCode,
  type ExpenseCategory,
  type ExpenseDTO,
  type ExpenseSplitInput,
  type GroupMember,
  type SplitType,
} from '@spliteasy/shared';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import {
  createExpense,
  extractErrorMessage,
  updateExpense,
  type ExpenseInputPayload,
} from '../../lib/api';
import { isoToDateInputValue, todayDateInputValue } from '../../lib/format';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  currency: CurrencyCode;
  members: GroupMember[];
  currentUserId: string;
  editingExpense?: ExpenseDTO | null;
  initialDraft?: Partial<ExpenseInputPayload> | null;
  onSaved: (expense: ExpenseDTO) => void;
}

function ExpenseForm({
  onClose,
  groupId,
  currency,
  members,
  currentUserId,
  editingExpense,
  initialDraft,
  onSaved,
}: Omit<ExpenseModalProps, 'open'>) {
  const [description, setDescription] = useState(
    () => editingExpense?.description ?? initialDraft?.description ?? '',
  );
  const [amountInput, setAmountInput] = useState(() => {
    if (editingExpense) return paiseToDecimalString(editingExpense.amountPaise);
    if (initialDraft?.amountPaise) return paiseToDecimalString(initialDraft.amountPaise);
    return '';
  });
  const [category, setCategory] = useState<ExpenseCategory>(
    () => editingExpense?.category ?? initialDraft?.category ?? 'other',
  );
  const [paidByUserId, setPaidByUserId] = useState(
    () => editingExpense?.paidBy.id ?? initialDraft?.paidByUserId ?? currentUserId,
  );
  const [incurredAt, setIncurredAt] = useState(() =>
    editingExpense ? isoToDateInputValue(editingExpense.incurredAt) : todayDateInputValue(),
  );
  const [notes, setNotes] = useState(() => editingExpense?.notes ?? initialDraft?.notes ?? '');
  const [splitType, setSplitType] = useState<SplitType>(
    () => editingExpense?.splitType ?? initialDraft?.splitType ?? 'equal',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (editingExpense) return editingExpense.splits.map((s) => s.userId);
    if (initialDraft?.splits?.length) return initialDraft.splits.map((s) => s.userId);
    return members.map((m) => m.userId);
  });
  const [exactInputs, setExactInputs] = useState<Record<string, string>>(() => {
    if (!editingExpense) return {};
    const map: Record<string, string> = {};
    for (const s of editingExpense.splits) map[s.userId] = paiseToDecimalString(s.amountPaise);
    return map;
  });
  const [percentInputs, setPercentInputs] = useState<Record<string, string>>(() => {
    if (!editingExpense) return {};
    const map: Record<string, string> = {};
    for (const s of editingExpense.splits) {
      if (s.percentage !== undefined) map[s.userId] = String(s.percentage);
    }
    return map;
  });
  const [shareInputs, setShareInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = '1';
    if (editingExpense) {
      for (const m of members) map[m.userId] = '0';
      for (const s of editingExpense.splits) {
        map[s.userId] = s.shares !== undefined ? String(s.shares) : '1';
      }
    }
    return map;
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totalPaise = useMemo(() => parseMoneyToPaise(amountInput) ?? 0, [amountInput]);

  const previewResult = useMemo(() => {
    if (totalPaise <= 0) return null;

    let inputs: ExpenseSplitInput[];
    if (splitType === 'equal') {
      inputs = selectedIds.map((userId) => ({ userId }));
    } else if (splitType === 'exact') {
      inputs = members
        .map((m) => {
          const raw = (exactInputs[m.userId] ?? '').trim();
          if (!raw) return null;
          const paise = parseMoneyToPaise(raw);
          return { userId: m.userId, amountPaise: paise ?? -1 };
        })
        .filter((x): x is { userId: string; amountPaise: number } => x !== null);
    } else if (splitType === 'shares') {
      inputs = members.map((m) => {
        const raw = (shareInputs[m.userId] ?? '').trim();
        const num = raw === '' ? 0 : Number(raw);
        return { userId: m.userId, shares: Number.isInteger(num) ? num : -1 };
      });
    } else {
      inputs = members
        .map((m) => {
          const raw = (percentInputs[m.userId] ?? '').trim();
          if (!raw) return null;
          const num = Number(raw);
          return { userId: m.userId, percentage: Number.isFinite(num) ? num : -1 };
        })
        .filter((x): x is { userId: string; percentage: number } => x !== null);
    }

    if (inputs.length === 0) return null;
    return computeSplits(totalPaise, splitType, inputs);
  }, [totalPaise, splitType, selectedIds, exactInputs, percentInputs, shareInputs, members]);

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const applyEvenPercentages = () => {
    if (members.length === 0) return;
    const baseBps = Math.floor(10_000 / members.length);
    let rem = 10_000 - baseBps * members.length;
    const next: Record<string, string> = {};
    for (const m of members) {
      const bps = baseBps + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      next[m.userId] = (bps / 100).toFixed(2);
    }
    setPercentInputs(next);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    const paise = parseMoneyToPaise(amountInput);
    if (paise === null || paise <= 0) {
      setError('Enter a valid amount greater than zero (up to 2 decimal places).');
      return;
    }

    const splitInputs: ExpenseSplitInput[] = [];
    if (splitType === 'equal') {
      for (const userId of selectedIds) splitInputs.push({ userId });
    } else if (splitType === 'exact') {
      for (const m of members) {
        const raw = (exactInputs[m.userId] ?? '').trim();
        if (!raw) continue;
        const parsed = parseMoneyToPaise(raw);
        if (parsed === null) {
          setError(`Invalid exact amount for ${m.name}.`);
          return;
        }
        splitInputs.push({ userId: m.userId, amountPaise: parsed });
      }
    } else if (splitType === 'shares') {
      for (const m of members) {
        const raw = (shareInputs[m.userId] ?? '').trim();
        const num = raw === '' ? 0 : Number(raw);
        if (!Number.isInteger(num) || num < 0 || num > 1000) {
          setError(`Shares for ${m.name} must be a whole number (0–1000).`);
          return;
        }
        splitInputs.push({ userId: m.userId, shares: num });
      }
    } else {
      for (const m of members) {
        const raw = (percentInputs[m.userId] ?? '').trim();
        if (!raw) continue;
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0 || num > 100) {
          setError(`Invalid percentage for ${m.name}.`);
          return;
        }
        splitInputs.push({ userId: m.userId, percentage: num });
      }
    }

    const validation = computeSplits(paise, splitType, splitInputs);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    const payload: ExpenseInputPayload = {
      description: description.trim(),
      category,
      amountPaise: paise,
      paidByUserId,
      splitType,
      splits: splitInputs,
      incurredAt,
      notes: notes.trim(),
    };

    setSubmitting(true);
    try {
      const saved = editingExpense
        ? await updateExpense(groupId, editingExpense.id, payload)
        : await createExpense(groupId, payload);
      onSaved(saved);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not save expense.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!editingExpense && (
        <div>
          <span className="block text-[11px] font-medium text-muted">Quick pick</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {QUICK_EXPENSE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setDescription(tpl.description);
                  setCategory(tpl.category);
                }}
                className="cursor-pointer rounded border border-border bg-canvas px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-ink/40 hover:text-ink"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Input
            id="expense-desc"
            label="Description"
            placeholder="Groceries, electricity bill, dinner..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <Input
          id="expense-amount"
          label={`Amount (${currency})`}
          placeholder="0.00"
          inputMode="decimal"
          className="tabular-nums"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Select
          id="expense-paidby"
          label="Paid by"
          value={paidByUserId}
          onChange={(e) => setPaidByUserId(e.target.value)}
        >
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
              {m.userId === currentUserId ? ' (you)' : ''}
            </option>
          ))}
        </Select>
        <Select
          id="expense-category"
          label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
        >
          {EXPENSE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {EXPENSE_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </Select>
        <Input
          id="expense-date"
          type="date"
          label="Date"
          value={incurredAt}
          onChange={(e) => setIncurredAt(e.target.value)}
          required
        />
      </div>

      <div className="rounded-md border border-border bg-canvas/50 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-ink">Split method</span>
          <div className="inline-flex flex-wrap rounded-md border border-border bg-surface p-0.5">
            {SPLIT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSplitType(type)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  splitType === type ? 'bg-accent text-accent-fg' : 'text-muted hover:text-ink'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        {splitType === 'percentage' && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={applyEvenPercentages}
              className="cursor-pointer text-[11px] font-medium text-muted underline underline-offset-2 hover:text-ink"
            >
              Distribute evenly
            </button>
          </div>
        )}

        <div className="mt-3 divide-y divide-border rounded-md border border-border bg-surface">
          {members.map((member) => {
            const previewShare = previewResult?.ok
              ? previewResult.splits.find((s) => s.userId === member.userId)?.amountPaise
              : undefined;

            return (
              <div
                key={member.userId}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                {splitType === 'equal' ? (
                  <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(member.userId)}
                      onChange={() => toggleMember(member.userId)}
                      className="h-4 w-4 rounded border-border accent-accent"
                    />
                    <span className="text-ink">{member.name}</span>
                  </label>
                ) : (
                  <span className="flex-1 text-ink">{member.name}</span>
                )}

                {splitType === 'equal' && (
                  <span className="text-xs text-muted tabular-nums">
                    {previewShare !== undefined ? formatMoney(previewShare, currency) : '—'}
                  </span>
                )}

                {splitType === 'exact' && (
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={exactInputs[member.userId] ?? ''}
                    onChange={(e) =>
                      setExactInputs((prev) => ({ ...prev, [member.userId]: e.target.value }))
                    }
                    className="h-8 w-28 rounded border border-border bg-surface px-2 text-right text-xs text-ink tabular-nums focus:border-ink focus:outline-none"
                  />
                )}

                {splitType === 'shares' && (
                  <div className="flex items-center gap-2">
                    {previewShare !== undefined && (
                      <span className="text-[11px] text-muted tabular-nums">
                        {formatMoney(previewShare, currency)}
                      </span>
                    )}
                    <div className="flex items-center">
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        step={1}
                        value={shareInputs[member.userId] ?? '1'}
                        onChange={(e) =>
                          setShareInputs((prev) => ({ ...prev, [member.userId]: e.target.value }))
                        }
                        className="h-8 w-16 rounded-l border border-border bg-surface px-2 text-right text-xs text-ink tabular-nums focus:border-ink focus:outline-none"
                      />
                      <span className="flex h-8 items-center rounded-r border border-l-0 border-border bg-canvas px-2 text-xs text-muted">
                        sh
                      </span>
                    </div>
                  </div>
                )}

                {splitType === 'percentage' && (
                  <div className="flex items-center gap-2">
                    {previewShare !== undefined && (
                      <span className="text-[11px] text-muted tabular-nums">
                        {formatMoney(previewShare, currency)}
                      </span>
                    )}
                    <div className="flex items-center">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={percentInputs[member.userId] ?? ''}
                        onChange={(e) =>
                          setPercentInputs((prev) => ({
                            ...prev,
                            [member.userId]: e.target.value,
                          }))
                        }
                        className="h-8 w-20 rounded-l border border-border bg-surface px-2 text-right text-xs text-ink tabular-nums focus:border-ink focus:outline-none"
                      />
                      <span className="flex h-8 items-center rounded-r border border-l-0 border-border bg-canvas px-2 text-xs text-muted">
                        %
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {previewResult && !previewResult.ok && (
          <p className="mt-2 text-xs text-negative">{previewResult.error}</p>
        )}
        {previewResult && previewResult.ok && totalPaise > 0 && (
          <p className="mt-2 text-[11px] text-muted tabular-nums">
            Balanced total: {formatMoney(totalPaise, currency)} across {previewResult.splits.length}{' '}
            {previewResult.splits.length === 1 ? 'person' : 'people'}
          </p>
        )}
      </div>

      <Textarea
        id="expense-notes"
        label="Notes (optional)"
        placeholder="Receipt reference or details"
        rows={2}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      {error && <p className="text-xs text-negative">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {editingExpense ? 'Save changes' : 'Add expense'}
        </Button>
      </div>
    </form>
  );
}

export function ExpenseModal(props: ExpenseModalProps) {
  const formKey = props.editingExpense?.id ?? (props.initialDraft ? 'draft' : 'new');
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.editingExpense ? 'Edit expense' : 'Add expense'}
      description={`All amounts are calculated precisely in ${props.currency} minor units.`}
      maxWidth="lg"
    >
      {props.open && <ExpenseForm key={formKey} {...props} />}
    </Modal>
  );
}
