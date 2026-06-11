import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/Toast';
import * as db from '@/db/database';
import type { Category, LocationAlbum } from '@/types';

interface NamedItem {
  id: string;
  name: string;
}

interface ManagedListProps {
  title: string;
  items: NamedItem[];
  addPlaceholder: string;
  inUseMessage: string;
  onAdd: (name: string) => Promise<void>;
  onDelete: (id: string) => Promise<{ ok: true } | { ok: false; reason: 'in_use' }>;
  onChanged: () => Promise<void>;
}

function ManagedList({
  title,
  items,
  addPlaceholder,
  inUseMessage,
  onAdd,
  onDelete,
  onChanged,
}: ManagedListProps) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<NamedItem | null>(null);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (items.some((item) => item.name.toLowerCase() === trimmed.toLowerCase())) {
      toast('Tên này đã tồn tại.', 'error');
      return;
    }
    await onAdd(trimmed);
    setName('');
    await onChanged();
    toast(`Đã thêm "${trimmed}".`, 'success');
  };

  const handleDelete = async (item: NamedItem) => {
    const result = await onDelete(item.id);
    setPendingDelete(null);
    if (!result.ok) {
      toast(inUseMessage, 'error');
      return;
    }
    await onChanged();
    toast(`Đã xoá "${item.name}".`, 'success');
  };

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{title}</h2>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between px-3 py-2 text-sm">
            {item.name}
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
      <div className="flex gap-2">
        <Input
          placeholder={addPlaceholder}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && void handleAdd()}
          aria-label={addPlaceholder}
        />
        <Button onClick={() => void handleAdd()} aria-label={`Thêm ${title.toLowerCase()}`}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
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

export function SettingsPage() {
  const { toast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationAlbum[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const reload = useCallback(async () => {
    setCategories(await db.getAllCategories());
    setLocations(await db.getAllLocationAlbums());
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleClearAll = async () => {
    await db.clearAllLocalData();
    setConfirmClear(false);
    await reload();
    toast('Đã xoá toàn bộ dữ liệu trên máy.', 'success');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Cài đặt</h1>

      <ManagedList
        title="Phân loại quán"
        items={categories}
        addPlaceholder="Tên phân loại mới"
        inUseMessage="Không thể xoá: vẫn còn quán dùng phân loại này."
        onAdd={async (name) => {
          const now = Date.now();
          await db.saveCategory({ id: crypto.randomUUID(), name, createdAt: now, updatedAt: now });
        }}
        onDelete={db.deleteCategory}
        onChanged={reload}
      />

      <ManagedList
        title="Album khu vực"
        items={locations}
        addPlaceholder="Tên khu vực mới"
        inUseMessage="Không thể xoá: vẫn còn quán dùng khu vực này."
        onAdd={async (name) => {
          const now = Date.now();
          await db.saveLocationAlbum({
            id: crypto.randomUUID(),
            name,
            createdAt: now,
            updatedAt: now,
          });
        }}
        onDelete={db.deleteLocationAlbum}
        onChanged={reload}
      />

      <section className="space-y-2">
        <h2 className="font-semibold text-destructive">Vùng nguy hiểm</h2>
        <Button variant="destructive" onClick={() => setConfirmClear(true)}>
          Xoá toàn bộ dữ liệu trên máy
        </Button>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="Xoá toàn bộ dữ liệu?"
        description="Toàn bộ quán, phân loại, khu vực và ảnh chờ upload trên máy sẽ bị xoá vĩnh viễn. Ảnh đã upload lên ImageKit không bị ảnh hưởng."
        confirmLabel="Xoá tất cả"
        onConfirm={() => void handleClearAll()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
