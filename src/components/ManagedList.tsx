import { useState } from 'react';
import { Image as ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { SearchInput } from '@/components/ui/search-input';
import { normalize } from '@/lib/placeSearch';

interface NamedItem {
  id: string;
  name: string;
  imageUrl?: string;
}

export interface ManagedListProps {
  title: string;
  items: NamedItem[];
  addPlaceholder: string;
  inUseMessage: string;
  /** When true, shows an extra input for an external featured image URL. */
  withImageUrl?: boolean;
  imageUrlPlaceholder?: string;
  onAdd: (name: string, imageUrl?: string) => Promise<void>;
  onUpdate: (id: string, name: string, imageUrl?: string) => Promise<void>;
  onDelete: (id: string) => Promise<{ ok: true } | { ok: false; reason: 'in_use' }>;
  onChanged: () => Promise<void>;
}

/** One shared list (dishes, place types, destinations) as a screen of its own. */
export function ManagedList({
  title,
  items,
  addPlaceholder,
  inUseMessage,
  withImageUrl = false,
  imageUrlPlaceholder = 'Link ảnh đại diện (tuỳ chọn)',
  onAdd,
  onUpdate,
  onDelete,
  onChanged,
}: ManagedListProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<NamedItem | null>(null);
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<NamedItem | null>(null);

  const needle = normalize(query);
  const visibleItems = items.filter((item) => normalize(item.name).includes(needle));

  const resetForm = () => {
    setEditing(null);
    setName('');
    setImageUrl('');
  };

  const openAdd = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (item: NamedItem) => {
    setEditing(item);
    setName(item.name);
    setImageUrl(item.imageUrl ?? '');
    setOpen(true);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast('Hãy nhập tên.', 'error');
      return;
    }
    // Duplicate check ignores the item currently being edited.
    if (
      items.some(
        (item) =>
          item.id !== editing?.id && item.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      toast('Tên này đã tồn tại.', 'error');
      return;
    }
    const trimmedUrl = imageUrl.trim();
    if (withImageUrl && trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      toast('Link ảnh phải bắt đầu bằng http:// hoặc https://', 'error');
      return;
    }
    const url = withImageUrl && trimmedUrl ? trimmedUrl : undefined;
    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, trimmed, url);
      } else {
        await onAdd(trimmed, url);
      }
      const wasEditing = editing !== null;
      resetForm();
      setOpen(false);
      await onChanged();
      toast(wasEditing ? `Đã cập nhật "${trimmed}".` : `Đã thêm "${trimmed}".`, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: NamedItem) => {
    setPendingDelete(null);
    try {
      const result = await onDelete(item.id);
      if (!result.ok) {
        toast(inUseMessage, 'error');
        return;
      }
      await onChanged();
      toast(`Đã xoá "${item.name}".`, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xoá được.', 'error');
    }
  };

  return (
    <section className="space-y-3">
      <ScreenHeader title={title} fallback="/settings">
        <Drawer
          open={open}
          busy={saving}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) resetForm();
          }}
        >
          <Button
            size="sm"
            variant="outline"
            aria-label={`Thêm ${title.toLowerCase()}`}
            onClick={openAdd}
          >
            <Plus className="h-4 w-4" /> Thêm
          </Button>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>
                {editing ? `Sửa ${title.toLowerCase()}` : `Thêm ${title.toLowerCase()}`}
              </DrawerTitle>
              <DrawerDescription>Nhập thông tin rồi bấm Lưu.</DrawerDescription>
            </DrawerHeader>
            <div className="space-y-3 overflow-y-auto px-4">
              <div className="space-y-1">
                <label htmlFor={`${title}-name`} className="text-sm font-medium">
                  Tên <span className="text-destructive">*</span>
                </label>
                <Input
                  id={`${title}-name`}
                  placeholder={addPlaceholder}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !withImageUrl) void handleSave();
                  }}
                  aria-label={addPlaceholder}
                  autoFocus
                />
              </div>
              {withImageUrl && (
                <div className="space-y-1">
                  <label htmlFor={`${title}-image`} className="text-sm font-medium">
                    Ảnh đại diện
                  </label>
                  <Input
                    id={`${title}-image`}
                    type="url"
                    inputMode="url"
                    placeholder={imageUrlPlaceholder}
                    value={imageUrl}
                    onChange={(event) => setImageUrl(event.target.value)}
                    aria-label={imageUrlPlaceholder}
                  />
                  {imageUrl.trim() && /^https?:\/\//i.test(imageUrl.trim()) && (
                    <img
                      src={imageUrl.trim()}
                      alt="Xem trước ảnh đại diện"
                      className="mt-1 h-28 w-full rounded-lg border border-border object-cover"
                    />
                  )}
                </div>
              )}
            </div>
            <DrawerFooter>
              <Button disabled={saving} onClick={() => void handleSave()}>
                {saving ? 'Đang lưu…' : 'Lưu'}
              </Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </ScreenHeader>
      {items.length > 8 && (
        <SearchInput label={`Tìm ${title.toLowerCase()}`} value={query} onChange={setQuery} />
      )}
      {visibleItems.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {items.length === 0 ? 'Chưa có mục nào.' : `Không thấy «${query.trim()}».`}
        </p>
      )}
      <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl bg-surface shadow-card">
        {visibleItems.map((item) => (
          <li key={item.id} className="flex items-center gap-1 px-1 py-1 text-sm">
            <button
              type="button"
              className="flex flex-1 items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-muted"
              aria-label={`Sửa ${item.name}`}
              onClick={() => openEdit(item)}
            >
              {withImageUrl &&
                (item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-10 w-10 shrink-0 rounded-md object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <ImageIcon className="h-4 w-4" />
                  </div>
                ))}
              <span className="flex-1 truncate">{item.name}</span>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Xoá ${item.name}`}
              onClick={() => setPendingDelete(item)}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Xoá "${pendingDelete?.name ?? ''}"?`}
        description="Hành động này không thể hoàn tác."
        confirmLabel="Xoá"
        onConfirm={() => pendingDelete && void handleDelete(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
