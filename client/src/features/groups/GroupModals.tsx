import { CURRENCY_CODES, type CurrencyCode, type GroupDetail } from '@spliteasy/shared';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../app/useAuth';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { createGroup, extractErrorMessage, joinGroupByCode } from '../../lib/api';

export function CreateGroupModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (group: GroupDetail) => void;
}) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(user?.defaultCurrency ?? 'INR');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const group = await createGroup({ name, description, currency });
      setName('');
      setDescription('');
      onCreated(group);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not create group.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create group"
      description="Create a shared ledger for roommates, trips, or recurring bills."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="group-name"
          label="Group name"
          placeholder="Flat 4B — Rent & Bills"
          value={name}
          onChange={(e) => setName(e.target.value)}
          minLength={2}
          required
        />
        <Textarea
          id="group-description"
          label="Description (optional)"
          placeholder="Shared rent, Wi-Fi, utilities, and groceries"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <Select
          id="group-currency"
          label="Currency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
        >
          {CURRENCY_CODES.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </Select>

        {error && <p className="text-xs text-negative">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Create group
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function JoinGroupModal({
  open,
  onClose,
  onJoined,
}: {
  open: boolean;
  onClose: () => void;
  onJoined: (group: GroupDetail) => void;
}) {
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const group = await joinGroupByCode(inviteCode.trim().toUpperCase());
      setInviteCode('');
      onJoined(group);
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid invite code.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Join group"
      description="Paste the 8-character invite code shared by a group member."
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="join-code"
          label="Invite code"
          placeholder="ABCD2345"
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
          className="font-mono uppercase tracking-wider"
          minLength={6}
          maxLength={12}
          required
        />

        {error && <p className="text-xs text-negative">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Join group
          </Button>
        </div>
      </form>
    </Modal>
  );
}
