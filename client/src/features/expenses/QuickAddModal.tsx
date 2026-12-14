import {
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  parseNaturalExpense,
  type GroupDetail,
  type GroupSummary,
} from '@spliteasy/shared';
import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import {
  createExpense,
  extractErrorMessage,
  fetchGroupDetail,
  type ExpenseInputPayload,
} from '../../lib/api';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  groups: GroupSummary[];
  activeGroup?: GroupDetail | null;
  currentUserId: string;
  onAdded: (groupId: string) => void;
  onOpenFullForm: (group: GroupDetail, draft: Partial<ExpenseInputPayload>) => void;
}

const EXAMPLES = [
  'Dinner at MTR 1240 paid by me',
  'Wifi bill 999 utilities',
  'Auto 280 split equal',
];

function QuickAddForm({
  onClose,
  groups,
  activeGroup,
  currentUserId,
  onAdded,
  onOpenFullForm,
}: Omit<QuickAddModalProps, 'open'>) {
  const [selectedGroupId, setSelectedGroupId] = useState(
    () => activeGroup?.id ?? groups[0]?.id ?? '',
  );
  const [fetchedGroup, setFetchedGroup] = useState<GroupDetail | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadedGroup =
    activeGroup && activeGroup.id === selectedGroupId
      ? activeGroup
      : fetchedGroup && fetchedGroup.id === selectedGroupId
        ? fetchedGroup
        : null;

  useEffect(() => {
    if (!selectedGroupId || (activeGroup && activeGroup.id === selectedGroupId)) {
      return;
    }

    let cancelled = false;
    fetchGroupDetail(selectedGroupId)
      .then((detail) => {
        if (!cancelled) setFetchedGroup(detail);
      })
      .catch(() => {
        if (!cancelled) setFetchedGroup(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedGroupId, activeGroup]);

  const parsed = useMemo(() => {
    if (!loadedGroup || !text.trim()) return null;
    return parseNaturalExpense(
      text,
      loadedGroup.members.map((m) => ({ userId: m.userId, name: m.name })),
      currentUserId,
    );
  }, [text, loadedGroup, currentUserId]);

  const payerName = useMemo(() => {
    if (!parsed || !loadedGroup) return '';
    return loadedGroup.members.find((m) => m.userId === parsed.paidByUserId)?.name ?? 'You';
  }, [parsed, loadedGroup]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!loadedGroup || !parsed) return;
    if (!parsed.amountPaise) {
      setError('Include an amount in your sentence (e.g., "Groceries 850").');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await createExpense(loadedGroup.id, {
        description: parsed.description,
        category: parsed.category,
        amountPaise: parsed.amountPaise,
        paidByUserId: parsed.paidByUserId,
        splitType: 'equal',
        splits: parsed.participantIds.map((userId) => ({ userId })),
      });
      onAdded(loadedGroup.id);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add expense.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefine = () => {
    if (!loadedGroup || !parsed) return;
    onClose();
    onOpenFullForm(loadedGroup, {
      description: parsed.description,
      amountPaise: parsed.amountPaise ?? undefined,
      category: parsed.category,
      paidByUserId: parsed.paidByUserId,
      splitType: 'equal',
      splits: parsed.participantIds.map((userId) => ({ userId })),
    });
  };

  if (groups.length === 0 && !activeGroup) {
    return <p className="text-sm text-muted">Create a group first before adding expenses.</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!activeGroup && groups.length > 1 && (
        <Select
          id="quick-group"
          label="Group"
          value={selectedGroupId}
          onChange={(e) => setSelectedGroupId(e.target.value)}
        >
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name} ({group.currency})
            </option>
          ))}
        </Select>
      )}

      <div>
        <input
          type="text"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Try: "Dinner at MTR 1240 paid by Ananya"'
          className="h-11 w-full rounded-md border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setText(example)}
              className="cursor-pointer rounded border border-border bg-canvas px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-ink/40 hover:text-ink"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      {parsed && loadedGroup && (
        <div className="rounded-md border border-border bg-canvas p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-ink">{parsed.description}</span>
            <span className="font-semibold text-ink tabular-nums">
              {parsed.amountPaise
                ? formatMoney(parsed.amountPaise, loadedGroup.currency)
                : 'Missing amount'}
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Badge>{EXPENSE_CATEGORY_LABELS[parsed.category]}</Badge>
            <Badge>Paid by {payerName}</Badge>
            <Badge>
              Equal split · {parsed.participantIds.length}{' '}
              {parsed.participantIds.length === 1 ? 'person' : 'people'}
            </Badge>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-negative">{error}</p>}

      <div className="flex items-center justify-between gap-2 pt-2">
        <Button variant="ghost" size="sm" disabled={!loadedGroup || !parsed} onClick={handleRefine}>
          Open full form
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            loading={submitting}
            disabled={!loadedGroup || !parsed?.amountPaise}
          >
            Add expense
          </Button>
        </div>
      </div>
    </form>
  );
}

export function QuickAddModal(props: QuickAddModalProps) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title="Quick add expense"
      description="Type naturally — parsed locally with zero external API keys."
    >
      {props.open && <QuickAddForm {...props} />}
    </Modal>
  );
}
