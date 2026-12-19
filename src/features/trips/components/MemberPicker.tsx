import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { findUserByUsername, type FoundUser } from '../services/tripMembersService';

/** Someone being added to a trip: an account found by username, or a bare name. */
export interface DraftMember {
  userId: string | null;
  displayName: string;
}

export interface MemberPickerProps {
  members: DraftMember[];
  onChange: (members: DraftMember[]) => void;
  /** Shown but never removable — the trip owner. */
  ownerName: string;
}

/**
 * Adds people two ways: an exact `@username` (an account, so the trip shows up
 * for them too) or a plain name (a guest who can still be charged a share).
 * The lookup is exact-match so this can't be used to browse other users.
 */
export function MemberPicker({ members, onChange, ownerName }: MemberPickerProps) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundUser | null | 'none'>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const search = async () => {
    const value = query.trim();
    if (!value) return;
    setSearching(true);
    setError('');
    try {
      const user = await findUserByUsername(value);
      setFound(user ?? 'none');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tìm được.');
    } finally {
      setSearching(false);
    }
  };

  const add = (member: DraftMember) => {
    const already = members.some((m) =>
      member.userId ? m.userId === member.userId : m.displayName === member.displayName
    );
    if (already) {
      setError('Người này đã có trong danh sách.');
      return;
    }
    onChange([...members, member]);
    setQuery('');
    setFound(null);
    setError('');
  };

  return (
    <div className="space-y-2.5">
      <ul className="space-y-1.5">
        <li className="flex items-center justify-between rounded-xl bg-surface-subtle px-3 py-2 text-sm">
          <span>
            {ownerName} <span className="text-muted-foreground">(bạn)</span>
          </span>
        </li>
        {members.map((m, i) => (
          <li
            key={`${m.userId ?? 'guest'}-${m.displayName}-${i}`}
            className="flex items-center justify-between rounded-xl bg-surface-subtle px-3 py-1.5 text-sm"
          >
            <span>
              {m.displayName}
              {!m.userId && <span className="ml-1 text-muted-foreground">(khách)</span>}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Bỏ ${m.displayName}`}
              onClick={() => onChange(members.filter((_, j) => j !== i))}
            >
              <X className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <Input
          value={query}
          placeholder="@tên đăng nhập hoặc tên khách"
          autoCapitalize="none"
          autoCorrect="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setFound(null);
            setError('');
          }}
        />
        <Button variant="outline" disabled={!query.trim() || searching} onClick={() => void search()}>
          {searching ? 'Đang tìm…' : 'Tìm'}
        </Button>
      </div>

      {found && found !== 'none' && (
        <button
          type="button"
          onClick={() => add({ userId: found.id, displayName: found.displayName })}
          className="flex w-full items-center justify-between rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm"
        >
          <span>
            {found.displayName} <span className="text-muted-foreground">@{found.username}</span>
          </span>
          <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
        </button>
      )}

      {found === 'none' && (
        <div className="rounded-xl border border-border bg-surface px-3 py-2 text-sm">
          <p className="text-muted-foreground">
            Không có tài khoản <strong>@{query.trim().toLowerCase()}</strong>.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 px-0"
            onClick={() => add({ userId: null, displayName: query.trim() })}
          >
            Thêm “{query.trim()}” làm khách
          </Button>
        </div>
      )}

      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
