import { useState } from 'react';
import { AtSign, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { ConfirmDialog } from '@/components/ui/dialog';
import { MemberPicker, type DraftMember } from './MemberPicker';
import type { TripMember } from '@/types';

export interface MembersDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TripMember[];
  ownerName: string;
  /** Only the owner can remove people. */
  isOwner: boolean;
  onAdd: (member: DraftMember) => Promise<void>;
  onRemove: (member: TripMember) => Promise<void>;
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
  ownerName,
  isOwner,
  onAdd,
  onRemove,
  disabled = false,
}: MembersDrawerProps) {
  const [error, setError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<TripMember | null>(null);

  const add = async (drafts: DraftMember[]) => {
    const draft = drafts[drafts.length - 1];
    if (!draft) return;
    setError('');
    try {
      await onAdd(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được.');
    }
  };

  const remove = async () => {
    if (!pendingRemove) return;
    try {
      await onRemove(pendingRemove);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xoá được.');
    } finally {
      setPendingRemove(null);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Người đi cùng</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-2">
          <p className="text-xs text-muted-foreground">
            Thành viên có tài khoản sẽ thấy chuyến này trong danh sách của họ và cùng thêm quán,
            bỏ phiếu, ghi chi tiêu trên <strong>cùng một chuyến</strong>. Khác với link chia sẻ —
            link chỉ cho xem, và ai chép thì thành chuyến riêng của họ.
          </p>

          <ul className="space-y-1">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex items-center gap-2 rounded-xl border border-border/70 bg-surface px-3 py-2"
              >
                {m.userId ? (
                  <AtSign className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                ) : (
                  <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{m.displayName}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {m.userId ? 'Có tài khoản — xem và sửa được' : 'Chỉ để chia tiền, không đăng nhập'}
                  </span>
                </span>
                {isOwner && m.displayName !== ownerName && (
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={disabled}
                    aria-label={`Xoá ${m.displayName} khỏi chuyến`}
                    onClick={() => setPendingRemove(m)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </li>
            ))}
          </ul>

          {!disabled && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Thêm người</p>
              <MemberPicker members={[]} onChange={(drafts) => void add(drafts)} ownerName="" />
              <p className="text-[11px] text-muted-foreground">
                Người được mời cần có tài khoản và đã đặt tên người dùng trong Cài đặt. Chưa đặt
                thì tìm không ra.
              </p>
            </div>
          )}

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DrawerFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DrawerFooter>
      </DrawerContent>

      <ConfirmDialog
        open={pendingRemove !== null}
        onCancel={() => setPendingRemove(null)}
        title="Xoá khỏi chuyến?"
        description={
          pendingRemove
            ? `${pendingRemove.displayName} sẽ không xem được chuyến này nữa. Các khoản chi đã ghi vẫn giữ nguyên.`
            : ''
        }
        confirmLabel="Xoá"
        onConfirm={() => void remove()}
      />
    </Drawer>
  );
}
