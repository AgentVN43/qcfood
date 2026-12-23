import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { findUserByUsername, type FoundUser } from '../services/tripMembersService';
import { MemberRow } from './MemberRow';

/** Someone being added to a trip: an account found by username, or a bare name. */
export interface DraftMember {
  userId: string | null;
  displayName: string;
}

export const memberRole = (userId: string | null) =>
  userId ? 'Có tài khoản, cùng sửa được' : 'Khách, chỉ để chia tiền';

export interface MemberAdderProps {
  /** Already on the trip, so nobody is added twice. */
  taken: readonly DraftMember[];
  /** Throwing shows the message and keeps what was typed. */
  onAdd: (member: DraftMember) => void | Promise<void>;
}

/**
 * Adds people two ways: an exact username (an account, so the trip shows up for
 * them too) or a plain name (a guest who can still be charged a share). The
 * lookup is exact-match so this can't be used to browse other users.
 */
export function MemberAdder({ taken, onAdd }: MemberAdderProps) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundUser | null | 'none'>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // People type the @ they see in front of usernames; it is not part of the name.
  const typed = query.trim().replace(/^@+/, '').trim();

  const run = async (work: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  const search = () =>
    typed && run(async () => setFound((await findUserByUsername(typed)) ?? 'none'), 'Không tìm được.');

  const add = (member: DraftMember) =>
    run(async () => {
      const already = taken.some((m) =>
        member.userId ? m.userId === member.userId : m.displayName === member.displayName
      );
      if (already) throw new Error('Người này đã có trong chuyến.');
      await onAdd(member);
      setQuery('');
      setFound(null);
    }, 'Không thêm được.');

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={query}
          aria-label="Thêm người đi cùng"
          placeholder="@username hoặc tên khách"
          autoCapitalize="none"
          autoCorrect="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setFound(null);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // Inside the trip form, Enter here must not create the trip.
            e.preventDefault();
            void search();
          }}
        />
        <Button variant="outline" disabled={!typed || busy} onClick={() => void search()}>
          {busy ? 'Đang tìm…' : 'Tìm'}
        </Button>
      </div>

      {found && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void add(
              found === 'none'
                ? { userId: null, displayName: typed }
                : { userId: found.id, displayName: found.displayName }
            )
          }
          className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="min-w-0 flex-1">
            {found === 'none' ? (
              <>
                Thêm «{typed}» làm khách
                <span className="block text-xs text-muted-foreground">
                  Không có tài khoản nào tên này.
                </span>
              </>
            ) : (
              <>
                {found.displayName} <span className="text-muted-foreground">@{found.username}</span>
              </>
            )}
          </span>
          <UserPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        </button>
      )}

      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export interface MemberPickerProps {
  members: DraftMember[];
  onChange: (members: DraftMember[]) => void;
  ownerName: string;
}

/** Who will be on a trip that does not exist yet. */
export function MemberPicker({ members, onChange, ownerName }: MemberPickerProps) {
  return (
    <div className="space-y-2">
      {members.length > 0 && (
        <ul className="space-y-1.5">
          <li>
            <MemberRow name={ownerName} role="Chủ chuyến (bạn)" />
          </li>
          {members.map((m) => (
            <li key={m.userId ?? `guest-${m.displayName}`}>
              <MemberRow
                name={m.displayName}
                role={memberRole(m.userId)}
                onRemove={() => onChange(members.filter((other) => other !== m))}
              />
            </li>
          ))}
        </ul>
      )}
      <MemberAdder taken={members} onAdd={(member) => onChange([...members, member])} />
    </div>
  );
}
