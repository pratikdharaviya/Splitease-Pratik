import type { NotificationDTO } from '@spliteasy/shared';
import { CheckCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, EmptyState } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';
import {
  extractErrorMessage,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/api';
import { formatRelativeTime } from '../../lib/format';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((res) => {
        if (active) {
          setItems(res.items);
          setUnreadCount(res.unreadCount);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load notifications.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleMarkOne = async (id: string) => {
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((item) => ({ ...item, read: true })));
      setUnreadCount(0);
      showToast('All notifications marked read');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <AppShell unreadCount={unreadCount}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">Inbox</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Notifications</h1>
          <p className="mt-1 text-sm text-muted">
            Payment confirmations, reminders, new expenses, and comment mentions.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={handleMarkAll}>
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </Button>
        )}
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-border bg-surface px-4 py-3 text-sm text-negative">
          {error}
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <div className="h-44 animate-pulse rounded-lg border border-border bg-surface" />
        ) : items.length === 0 ? (
          <EmptyState
            title="All caught up"
            description="When someone adds an expense, reports a payment, comments, or sends a reminder, it shows up here."
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {items.map((item) => (
              <li
                key={item.id}
                className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 ${
                  item.read ? 'bg-surface' : 'bg-canvas/70'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{item.title}</span>
                    {!item.read && <Badge tone="positive">New</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs leading-5 text-muted">{item.message}</p>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted">
                    <span>{formatRelativeTime(item.createdAt)}</span>
                    {item.groupId && (
                      <Link
                        to={`/groups/${item.groupId}`}
                        className="font-medium text-ink underline-offset-2 hover:underline"
                      >
                        Open group
                      </Link>
                    )}
                  </div>
                </div>
                {!item.read && (
                  <Button variant="ghost" size="sm" onClick={() => handleMarkOne(item.id)}>
                    Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
