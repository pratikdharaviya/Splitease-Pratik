import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  RECURRING_FREQUENCIES,
  parseMoneyToPaise,
  type CurrencyCode,
  type ExpenseCategory,
  type GroupMember,
  type RecurringFrequency,
  type RecurringRuleDTO,
} from '@spliteasy/shared';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { createRecurringRule, extractErrorMessage } from '../../lib/api';
import { todayDateInputValue } from '../../lib/format';

interface RecurringRuleModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  currency: CurrencyCode;
  members: GroupMember[];
  currentUserId: string;
  onCreated: (rule: RecurringRuleDTO) => void;
}

function RecurringRuleForm({
  onClose,
  groupId,
  currency,
  members,
  currentUserId,
  onCreated,
}: Omit<RecurringRuleModalProps, 'open'>) {
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('rent');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [paidByUserId, setPaidByUserId] = useState(currentUserId);
  const [nextDueDate, setNextDueDate] = useState(todayDateInputValue);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => members.map((m) => m.userId));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    const paise = parseMoneyToPaise(amountInput);
    if (paise === null || paise <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one participant.');
      return;
    }

    setSubmitting(true);
    try {
      const rule = await createRecurringRule(groupId, {
        description: description.trim(),
        category,
        amountPaise: paise,
        paidByUserId,
        splitType: 'equal',
        splits: selectedIds.map((userId) => ({ userId })),
        frequency,
        nextDueDate,
      });
      onCreated(rule);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not create recurring bill.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Input
            id="rec-desc"
            label="Bill name"
            placeholder="Monthly rent, Airtel Fiber..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <Input
          id="rec-amount"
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
          id="rec-freq"
          label="Frequency"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
        >
          {RECURRING_FREQUENCIES.map((freq) => (
            <option key={freq} value={freq}>
              {freq.charAt(0).toUpperCase() + freq.slice(1)}
            </option>
          ))}
        </Select>
        <Select
          id="rec-cat"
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
          id="rec-date"
          type="date"
          label="Next due"
          value={nextDueDate}
          onChange={(e) => setNextDueDate(e.target.value)}
          required
        />
      </div>

      <Select
        id="rec-payer"
        label="Usually paid by"
        value={paidByUserId}
        onChange={(e) => setPaidByUserId(e.target.value)}
      >
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {m.name}
          </option>
        ))}
      </Select>

      <div>
        <span className="block text-xs font-medium text-ink">Split equally among</span>
        <div className="mt-1.5 divide-y divide-border rounded-md border border-border bg-surface">
          {members.map((m) => (
            <label
              key={m.userId}
              className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-ink"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(m.userId)}
                onChange={() => toggleMember(m.userId)}
                className="h-4 w-4 accent-accent"
              />
              <span>{m.name}</span>
            </label>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-negative">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          Save schedule
        </Button>
      </div>
    </form>
  );
}

export function RecurringRuleModal(props: RecurringRuleModalProps) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title="Schedule recurring bill"
      description="Ideal for flat rent, Wi-Fi, electricity, maid, or hostel mess bills."
    >
      {props.open && <RecurringRuleForm {...props} />}
    </Modal>
  );
}
