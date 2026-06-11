import { useCallback, useEffect, useState } from 'react';
import { Cloud, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/Toast';
import * as db from '@/db/database';
import { getCloudSyncConfigStatus, getCloudSyncUserId, syncWithSupabase } from '@/services/cloudSyncClient';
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

/**
 * Shows whether the ImageKit env vars were baked into this bundle and lets
 * the user ping the auth Worker — the two things that silently break
 * uploads on a misconfigured deploy.
 */
function ImageKitDiagnostics() {
  const { toast } = useToast();
  const [checking, setChecking] = useState(false);

  const vars: Array<{ name: string; value: string | undefined }> = [
    { name: 'VITE_IMAGEKIT_PUBLIC_KEY', value: import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY },
    { name: 'VITE_IMAGEKIT_URL_ENDPOINT', value: import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT },
    { name: 'VITE_IMAGEKIT_AUTH_ENDPOINT', value: import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT },
  ];

  const mask = (value: string) =>
    value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-6)}` : value;

  const testAuth = async () => {
    const endpoint = import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT;
    if (!endpoint) {
      toast('Thiếu VITE_IMAGEKIT_AUTH_ENDPOINT trong bundle này.', 'error');
      return;
    }
    setChecking(true);
    try {
      const response = await fetch(endpoint);
      const body = (await response.json()) as { token?: string; signature?: string };
      if (response.ok && body.token && body.signature) {
        toast('Worker auth OK — đã nhận được chữ ký upload.', 'success');
      } else {
        toast(`Worker trả về HTTP ${response.status} hoặc thiếu token/signature.`, 'error');
      }
    } catch (error) {
      toast(
        `Không gọi được Worker: ${error instanceof Error ? error.message : 'lỗi mạng'}`,
        'error'
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Chẩn đoán ImageKit</h2>
      <ul className="space-y-1 rounded-lg border border-border p-3 text-xs" data-testid="imagekit-diagnostics">
        {vars.map(({ name, value }) => (
          <li key={name} className="flex items-center justify-between gap-2">
            <code>{name}</code>
            {value ? (
              <span className="text-green-700">✓ {mask(value)}</span>
            ) : (
              <span className="font-medium text-destructive">✗ thiếu trong bundle</span>
            )}
          </li>
        ))}
      </ul>
      <Button variant="outline" disabled={checking} onClick={() => void testAuth()}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra kết nối Worker'}
      </Button>
    </section>
  );
}

function CloudSyncPanel({ onSynced }: { onSynced: () => Promise<void> }) {
  const { toast } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const status = getCloudSyncConfigStatus();
  const syncUserId = getCloudSyncUserId();

  const runSync = async () => {
    if (!status.configured) {
      toast(`Cloud Sync thiếu cấu hình: ${status.missing.join(', ')}`, 'error');
      return;
    }

    setSyncing(true);
    try {
      const result = await syncWithSupabase();
      await onSynced();
      const summary = [
        `${result.pushed} đẩy lên`,
        `${result.pulled} kéo về`,
        `${result.deletedLocal} xoá local`,
        `${result.deletedRemote} xoá cloud`,
      ].join(', ');
      setLastResult(summary);
      toast(`Đồng bộ xong: ${summary}.`, 'success');
    } catch (error) {
      toast(
        `Đồng bộ thất bại: ${error instanceof Error ? error.message : 'lỗi không xác định'}`,
        'error'
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <Cloud className="h-4 w-4 text-primary" />
        <h2 className="font-semibold">Cloud Sync</h2>
      </div>
      <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
        {status.configured ? (
          <p className="text-green-700">
            Đã cấu hình Supabase cho namespace <code>{syncUserId}</code>.
          </p>
        ) : (
          <p className="text-destructive">
            Thiếu cấu hình: <code>{status.missing.join(', ')}</code>.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Chỉ đồng bộ ghi chú, phân loại và khu vực. Ảnh chưa upload lên ImageKit vẫn chỉ nằm trên
          thiết bị hiện tại.
        </p>
        {lastResult && <p className="text-xs text-muted-foreground">Lần cuối: {lastResult}</p>}
        <Button
          variant="outline"
          disabled={syncing || !status.configured}
          onClick={() => void runSync()}
        >
          <RefreshCw className={syncing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
          {syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
        </Button>
      </div>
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

      <ImageKitDiagnostics />

      <CloudSyncPanel onSynced={reload} />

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
