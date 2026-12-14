import type { ExpenseCommentDTO } from '@spliteasy/shared';
import { Send, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';
import {
  createExpenseComment,
  deleteExpenseComment,
  extractErrorMessage,
  fetchExpenseComments,
} from '../../lib/api';
import { formatRelativeTime } from '../../lib/format';

interface ExpenseCommentsProps {
  groupId: string;
  expenseId: string;
  currentUserId: string;
  canModerate: boolean;
  onCountChange?: (delta: number) => void;
}

export function ExpenseComments({
  groupId,
  expenseId,
  currentUserId,
  canModerate,
  onCountChange,
}: ExpenseCommentsProps) {
  const { showToast } = useToast();
  const [comments, setComments] = useState<ExpenseCommentDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchExpenseComments(groupId, expenseId)
      .then((list) => {
        if (active) setComments(list);
      })
      .catch(() => {
        if (active) setComments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId, expenseId]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const created = await createExpenseComment(groupId, expenseId, trimmed);
      setComments((prev) => [...prev, created]);
      setBody('');
      onCountChange?.(1);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not post comment.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteExpenseComment(groupId, expenseId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onCountChange?.(-1);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not delete comment.'), 'error');
    }
  };

  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
        Discussion ({comments.length})
      </p>

      {loading ? (
        <p className="mt-2 text-xs text-muted">Loading comments...</p>
      ) : (
        <>
          {comments.length > 0 && (
            <ul className="mt-2 space-y-2">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-ink">{comment.author.name}</span>
                    <span className="ml-2 text-[11px] text-muted">
                      {formatRelativeTime(comment.createdAt)}
                    </span>
                    <p className="mt-0.5 leading-5 text-ink">{comment.body}</p>
                  </div>
                  {(comment.author.id === currentUserId || canModerate) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(comment.id)}
                      className="cursor-pointer rounded p-1 text-muted hover:text-negative"
                      aria-label="Delete comment"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleSubmit} className="mt-2.5 flex gap-2">
            <input
              type="text"
              placeholder="Add a note or question..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={500}
              className="h-8 flex-1 rounded-md border border-border bg-surface px-2.5 text-xs text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
            />
            <Button type="submit" size="sm" variant="secondary" loading={submitting}>
              <Send className="h-3 w-3" />
              Post
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
