import { useEffect, useState, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmInline } from '@/components/ui/confirm-inline';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import type { TripMember } from '@/types';
import { MemberAdder, memberRole, type DraftMember } from './MemberPicker';
import { MemberRow } from './MemberRow';

export interface MembersDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TripMember[];
  /** Only the owner can remove people. */
  isOwner: boolean;
  onAdd: (member: DraftMember) => Promise<void>;
  onRemove: (member: TripMember) => Promise<void>;
  /** Takes the person looking off the trip; absent for the owner. */
  onLeave?: () => Promise<void>;
  /** The invite link, above adding people by hand. */
  inviteLink?: ReactNode;
  disabled?: boolean;
}

/**
 * Who is on the trip, and how to add someone.
 *
 * Deliberately NOT the share drawer. Inviting someone and publishing a link are
 * two different things and were easy to confuse: a member edits the one real
 * trip with you, while a share link hands out a read-only copy that stops
 * tracking the original the moment it is cloned. Each gets its own door.
 */
export function MembersDrawer({
  open,
  onOpenChange,
  members,
  isOwner,
  onAdd,
  onRemove,
  onLeave,
  inviteLink,
  disabled = false,
}: MembersDrawerProps) {
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (open) return;
    setRemoving(null);
    setLeaving(false);
    setError('');
  }, [open]);

  const remove = async (member: TripMember) => {
    setBusy(true);
    setError('');
    try {
      await onRemove(member);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xoá được.');
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const leave = async () => {
    if (!onLeave) return;
    setBusy(true);
    setError('');
    try {
      await onLeave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không rời được chuyến.');
    } finally {
      setBusy(false);
      setLeaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Thành viên chuyến đi ({members.length})</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <ul className="space-y-1.5">
            {members.map((m) => (
              <li key={m.id}>
                {removing === m.id ? (
                  <ConfirmInline
                    message={`Bỏ ${m.displayName} khỏi chuyến này?`}
                    confirmLabel="Bỏ"
                    disabled={busy || disabled}
                    onCancel={() => setRemoving(null)}
                    onConfirm={() => void remove(m)}
                  />
                ) : (
                  <MemberRow
                    name={m.displayName}
                    role={m.role === 'owner' ? 'Chủ chuyến' : memberRole(m.userId)}
                    {...(isOwner && !disabled && m.role !== 'owner'
                      ? { onRemove: () => setRemoving(m.id) }
                      : {})}
                  />
                )}
              </li>
            ))}
          </ul>

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}

          {!disabled && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Mời thêm người</h3>
              {inviteLink}
              <MemberAdder taken={members} onAdd={onAdd} />
              <p className="text-xs text-muted-foreground">
                Thêm tay: tìm bạn bằng username, hoặc gõ tên để thêm khách chỉ chia tiền.
              </p>
            </section>
          )}

          {!disabled &&
            onLeave &&
            (leaving ? (
              <ConfirmInline
                message="Rời chuyến này? Bạn sẽ không xem hay sửa được nữa."
                confirmLabel="Rời chuyến"
                disabled={busy}
                onCancel={() => setLeaving(false)}
                onConfirm={() => void leave()}
              />
            ) : (
              <Button
                variant="ghost"
                className="w-full text-destructive"
                onClick={() => setLeaving(true)}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" /> Rời chuyến
              </Button>
            ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
