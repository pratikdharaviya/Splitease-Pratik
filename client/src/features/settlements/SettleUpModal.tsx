import {
  formatMoney,
  paiseToDecimalString,
  parseMoneyToPaise,
  type CurrencyCode,
  type GroupMember,
  type SettlementDTO,
} from '@spliteasy/shared';
import { Copy, ExternalLink } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/useToast';
import { createSettlement, extractErrorMessage, reportSettlementPayment } from '../../lib/api';
import { todayDateInputValue } from '../../lib/format';

interface SettleUpModalProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  currency: CurrencyCode;
  members: GroupMember[];
  initialFromUserId?: string;
  initialToUserId?: string;
  initialAmountPaise?: number;
  initialTab?: 'record' | 'upi';
  onSaved: (settlement: SettlementDTO) => void;
}

function SettleUpForm({
  onClose,
  groupId,
  groupName,
  currency,
  members,
  initialFromUserId,
  initialToUserId,
  initialAmountPaise,
  initialTab = 'record',
  onSaved,
}: Omit<SettleUpModalProps, 'open'>) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'record' | 'upi'>(initialTab);
  const [fromUserId, setFromUserId] = useState(() => initialFromUserId ?? members[0]?.userId ?? '');
  const [toUserId, setToUserId] = useState(() => {
    if (initialToUserId) return initialToUserId;
    const from = initialFromUserId ?? members[0]?.userId ?? '';
    return members.find((m) => m.userId !== from)?.userId ?? '';
  });
  const [amountInput, setAmountInput] = useState(() =>
    initialAmountPaise ? paiseToDecimalString(initialAmountPaise) : '',
  );
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [settledAt, setSettledAt] = useState(todayDateInputValue);
  const [requireConfirmation, setRequireConfirmation] = useState(() => initialTab === 'upi');
  const [qrState, setQrState] = useState<{ uri: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const receiver = useMemo(
    () => members.find((m) => m.userId === toUserId) ?? null,
    [members, toUserId],
  );
  const parsedPaise = useMemo(() => parseMoneyToPaise(amountInput), [amountInput]);

  const upiUri = useMemo(() => {
    if (!receiver?.upiId || !parsedPaise || parsedPaise <= 0 || currency !== 'INR') return null;
    const params = new URLSearchParams({
      pa: receiver.upiId,
      pn: receiver.name,
      am: paiseToDecimalString(parsedPaise),
      cu: 'INR',
      tn: `SplitEasy - ${groupName}`.slice(0, 50),
    });
    return `upi://pay?${params.toString()}`;
  }, [receiver, parsedPaise, currency, groupName]);

  useEffect(() => {
    if (tab !== 'upi' || !upiUri) return;

    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 1,
      color: { dark: '#111827', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrState({ uri: upiUri, url });
      })
      .catch(() => {
        if (active) setQrState(null);
      });

    return () => {
      active = false;
    };
  }, [tab, upiUri]);

  const qrDataUrl = upiUri && qrState?.uri === upiUri ? qrState.url : null;

  const handleSubmit = async (event?: FormEvent) => {
    event?.preventDefault();
    setError('');

    if (!fromUserId || !toUserId || fromUserId === toUserId) {
      setError('Choose two different members.');
      return;
    }
    if (parsedPaise === null || parsedPaise <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }

    const payload = {
      fromUserId,
      toUserId,
      amountPaise: parsedPaise,
      reference: reference.trim(),
      note: note.trim() || (tab === 'upi' ? 'Paid via UPI' : ''),
      settledAt,
    };

    setSubmitting(true);
    try {
      const saved = requireConfirmation
        ? await reportSettlementPayment(groupId, payload)
        : await createSettlement(groupId, payload);
      onSaved(saved);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not record settlement.'));
    } finally {
      setSubmitting(false);
    }
  };

  const copyUpi = async () => {
    if (!receiver?.upiId) return;
    await navigator.clipboard.writeText(receiver.upiId);
    showToast('UPI ID copied');
  };

  return (
    <>
      {currency === 'INR' && (
        <div className="mb-4 inline-flex rounded-md border border-border bg-canvas p-0.5">
          <button
            type="button"
            onClick={() => setTab('record')}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'record' ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            Record payment
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('upi');
              setRequireConfirmation(true);
            }}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'upi' ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            Pay via UPI QR
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            id="settle-from"
            label="Paid by"
            value={fromUserId}
            onChange={(e) => setFromUserId(e.target.value)}
          >
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </Select>
          <Select
            id="settle-to"
            label="Paid to"
            value={toUserId}
            onChange={(e) => setToUserId(e.target.value)}
          >
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="settle-amount"
            label={`Amount (${currency})`}
            placeholder="0.00"
            inputMode="decimal"
            className="tabular-nums"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            required
          />
          <Input
            id="settle-date"
            type="date"
            label="Date"
            value={settledAt}
            onChange={(e) => setSettledAt(e.target.value)}
            required
          />
        </div>

        {tab === 'upi' && currency === 'INR' && (
          <div className="rounded-md border border-border bg-canvas p-4 text-center">
            {!receiver?.upiId ? (
              <p className="text-xs leading-5 text-muted">
                <strong>{receiver?.name ?? 'This member'}</strong> hasn&apos;t added a UPI ID yet.
                They can add one anytime under <strong>Settings</strong>.
              </p>
            ) : !upiUri ? (
              <p className="text-xs text-muted">Enter a valid amount to generate the QR code.</p>
            ) : (
              <div className="flex flex-col items-center gap-3">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`UPI QR code for ${receiver.name}`}
                    className="h-44 w-44 rounded-md border border-border bg-white p-2"
                  />
                )}
                <div>
                  <p className="text-sm font-semibold text-ink tabular-nums">
                    {formatMoney(parsedPaise ?? 0, 'INR')}
                  </p>
                  <button
                    type="button"
                    onClick={copyUpi}
                    className="mt-0.5 inline-flex cursor-pointer items-center gap-1 font-mono text-xs text-muted hover:text-ink"
                  >
                    <span>{receiver.upiId}</span>
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
                <a
                  href={upiUri}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-canvas"
                >
                  Open in UPI app
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="settle-ref"
            label="UTR / reference (optional)"
            placeholder="UPI or bank ref #"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <Input
            id="settle-note"
            label="Note (optional)"
            placeholder="Cash, GPay, bank transfer..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-canvas/60 px-3 py-2.5 text-xs">
          <input
            type="checkbox"
            checked={requireConfirmation}
            onChange={(e) => setRequireConfirmation(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-accent"
          />
          <span>
            <strong className="font-medium text-ink">Require receiver confirmation</strong>
            <span className="mt-0.5 block text-muted">
              Notifies {receiver?.name ?? 'the recipient'} to verify receipt before balances update.
            </span>
          </span>
        </label>

        {error && <p className="text-xs text-negative">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {requireConfirmation ? 'Report payment' : 'Record confirmed payment'}
          </Button>
        </div>
      </form>
    </>
  );
}

export function SettleUpModal(props: SettleUpModalProps) {
  const key = `${props.initialFromUserId ?? ''}-${props.initialToUserId ?? ''}-${props.initialAmountPaise ?? ''}-${props.initialTab ?? 'record'}`;
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title="Settle balance"
      description="Record a confirmed payment or report a transfer for receiver verification."
      maxWidth="md"
    >
      {props.open && <SettleUpForm key={key} {...props} />}
    </Modal>
  );
}
