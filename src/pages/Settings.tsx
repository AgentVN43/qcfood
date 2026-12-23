import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { ReportedPlaces } from '@/components/ReportedPlaces';
import { useToast } from '@/components/Toast';
import * as db from '@/db/database';
import * as places from '@/services/placesService';
import { useAuth } from '@/hooks/useAuth';
import * as profile from '@/services/profileService';
import type { Category, LocationAlbum, Tag } from '@/types';

interface NamedItem {
  id: string;
  name: string;
  imageUrl?: string;
}

interface ManagedListProps {
  title: string;
  items: NamedItem[];
  addPlaceholder: string;
  inUseMessage: string;
  /** When true, shows an extra input for an external featured image URL. */
  withImageUrl?: boolean;
  imageUrlPlaceholder?: string;
  /** When true, shows a search box that filters the list (for long lists). */
  searchable?: boolean;
  onAdd: (name: string, imageUrl?: string) => Promise<void>;
  onUpdate: (id: string, name: string, imageUrl?: string) => Promise<void>;
  onDelete: (id: string) => Promise<{ ok: true } | { ok: false; reason: 'in_use' }>;
  onChanged: () => Promise<void>;
}

function ManagedList({
  title,
  items,
  addPlaceholder,
  inUseMessage,
  withImageUrl = false,
  imageUrlPlaceholder = 'Link ảnh đại diện (tuỳ chọn)',
  searchable = false,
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

  const visibleItems = searchable && query.trim()
    ? items.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    : items;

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
    } finally {
      setSaving(false);
    }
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
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <Drawer
          open={open}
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
            <div className="space-y-3 px-4">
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
              <DrawerClose asChild>
                <Button variant="outline">Huỷ</Button>
              </DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </div>
      {searchable && (
        <Input
          placeholder={`Tìm trong ${title.toLowerCase()}…`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={`Tìm ${title.toLowerCase()}`}
        />
      )}
      <ul className="divide-y divide-border rounded-lg border border-border">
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

/**
 * Shows whether the ImageKit env vars were baked into this bundle and lets
 * the user ping the auth Worker — the two things that silently break
 * uploads on a misconfigured deploy.
 */
function ImageKitDiagnostics() {
  // const { toast } = useToast();
  // const [checking, setChecking] = useState(false);

  // const vars: Array<{ name: string; value: string | undefined }> = [
  //   { name: 'VITE_IMAGEKIT_PUBLIC_KEY', value: import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY },
  //   { name: 'VITE_IMAGEKIT_URL_ENDPOINT', value: import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT },
  //   { name: 'VITE_IMAGEKIT_AUTH_ENDPOINT', value: import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT },
  // ];

  // const mask = (value: string) =>
  //   value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-6)}` : value;

  // const testAuth = async () => {
  //   const endpoint = import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT;
  //   if (!endpoint) {
  //     toast('Thiếu VITE_IMAGEKIT_AUTH_ENDPOINT trong bundle này.', 'error');
  //     return;
  //   }
  //   setChecking(true);
  //   try {
  //     const response = await fetch(endpoint);
  //     const body = (await response.json()) as { token?: string; signature?: string };
  //     if (response.ok && body.token && body.signature) {
  //       toast('Worker auth OK — đã nhận được chữ ký upload.', 'success');
  //     } else {
  //       toast(`Worker trả về HTTP ${response.status} hoặc thiếu token/signature.`, 'error');
  //     }
  //   } catch (error) {
  //     toast(
  //       `Không gọi được Worker: ${error instanceof Error ? error.message : 'lỗi mạng'}`,
  //       'error'
  //     );
  //   } finally {
  //     setChecking(false);
  //   }
  // };

  return (
    <section className="space-y-2">
      {/* <h2 className="font-semibold">Chẩn đoán ImageKit</h2>
      <ul className="space-y-1 rounded-lg border border-border p-3 text-xs" data-testid="imagekit-diagnostics">
        {vars.map(({ name, value }) => (
          <li key={name} className="flex items-center justify-between gap-2">
            <code>{name}</code>
            {value ? (
              <span className="text-success">✓ {mask(value)}</span>
            ) : (
              <span className="font-medium text-destructive">✗ thiếu trong bundle</span>
            )}
          </li>
        ))}
      </ul>
      <Button variant="outline" disabled={checking} onClick={() => void testAuth()}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra kết nối Worker'}
      </Button> */}
    </section>
  );
}

/**
 * The username is how friends find you when they add you to a trip, so it is
 * claimed here once and shown read-only afterwards until "Đổi" is pressed.
 */
function UsernameField() {
  const { toast } = useToast();
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const me = await profile.getMyProfile();
        setCurrent(me?.username ?? null);
      } catch {
        setCurrent(null);
      }
    })();
  }, []);

  if (current === undefined) return null;

  const save = async () => {
    const problem = profile.validateUsername(draft);
    if (problem) return toast(problem, 'error');
    setSaving(true);
    try {
      const next = draft.trim().toLowerCase();
      await profile.setMyUsername(next);
      setCurrent(next);
      setEditing(false);
      toast('Đã lưu tên đăng nhập.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm">
          Tên đăng nhập:{' '}
          {current ? (
            <strong>@{current}</strong>
          ) : (
            <span className="text-muted-foreground">chưa đặt — bạn bè chưa tìm được bạn</span>
          )}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setDraft(current ?? '');
            setEditing(true);
          }}
        >
          {current ? 'Đổi' : 'Đặt tên'}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium" htmlFor="username">
        Tên đăng nhập
      </label>
      <Input
        id="username"
        value={draft}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="vd: an_nk"
        onChange={(e) => setDraft(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        3–20 ký tự, chỉ chữ thường, số và dấu gạch dưới.
      </p>
      <div className="flex gap-2">
        <Button size="sm" disabled={saving} onClick={() => void save()}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </Button>
        <Button size="sm" variant="ghost" disabled={saving} onClick={() => setEditing(false)}>
          Hủy
        </Button>
      </div>
    </div>
  );
}

function AccountPanel() {
  const { user, role, configured, signOut } = useAuth();

  const header = (
    <div className="flex items-center gap-2">
      <Cloud className="h-4 w-4 text-primary" />
      <h2 className="font-semibold">Tài khoản</h2>
    </div>
  );

  if (!configured) {
    return (
      <section className="space-y-2">
        {header}
        <p className="rounded-lg border border-border p-3 text-sm text-destructive">
          Thiếu cấu hình Supabase (<code>VITE_SUPABASE_URL</code>,{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>) trong bản build này.
        </p>
      </section>
    );
  }

  // When configured, the auth gate guarantees a signed-in user here.
  if (!user) return null;

  return (
    <section className="space-y-2">
      {header}
      <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
        <p className="text-success">
          Đang đăng nhập: <strong>{user.email}</strong>
          {role && role !== 'user' && (
            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
              {role}
            </span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          Dữ liệu được lưu trên đám mây và đồng bộ tự động giữa các thiết bị.
        </p>
        <UsernameField />
        <Button variant="ghost" onClick={() => void signOut()}>
          Đăng xuất
        </Button>
      </div>
    </section>
  );
}


export function SettingsPage() {
  const { toast } = useToast();
  const { isStaff, role } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationAlbum[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const reload = useCallback(async () => {
    setCategories(await places.getCategories());
    setLocations(await places.getLocationAlbums());
    setTags(await places.getTags());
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

      {role === 'admin' && <ReportedPlaces />}

      {isStaff && (
        <>
          <p className="rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary">
            Khu vực quản trị (admin/mod): món, phân loại quán và điểm đến dùng chung cho mọi người.
          </p>

          <ManagedList
            title="Món"
            items={tags}
            addPlaceholder="Tên nhóm món mới (VD: Bún - Phở - Mỳ)"
            inUseMessage="Còn quán đang gắn món này — bỏ gắn trước rồi mới xoá được."
            searchable
            onAdd={async (name) => {
              const now = Date.now();
              await places.saveTag({ id: crypto.randomUUID(), name, createdAt: now, updatedAt: now });
            }}
            onUpdate={async (id, name) => {
              const now = Date.now();
              await places.saveTag({ id, name, createdAt: now, updatedAt: now });
            }}
            onDelete={places.deleteTag}
            onChanged={reload}
          />

          <ManagedList
            title="Phân loại quán"
            items={categories}
            addPlaceholder="Tên phân loại mới (VD: Quán cóc)"
            inUseMessage="Không thể xoá phân loại này."
            onAdd={async (name) => {
              const now = Date.now();
              await places.saveCategory({
                id: crypto.randomUUID(),
                name,
                createdAt: now,
                updatedAt: now,
              });
            }}
            onUpdate={async (id, name) => {
              const now = Date.now();
              await places.saveCategory({ id, name, createdAt: now, updatedAt: now });
            }}
            onDelete={places.deleteCategory}
            onChanged={reload}
          />

          <ManagedList
            title="Điểm đến"
            items={locations}
            addPlaceholder="Tên điểm đến mới (VD: Đà Lạt)"
            inUseMessage="Không thể xoá điểm đến này."
            withImageUrl
            searchable
            imageUrlPlaceholder="Link ảnh đại diện điểm đến (tuỳ chọn)"
            onAdd={async (name, imageUrl) => {
              const now = Date.now();
              await places.saveLocationAlbum({
                id: crypto.randomUUID(),
                name,
                ...(imageUrl ? { imageUrl } : {}),
                createdAt: now,
                updatedAt: now,
              });
            }}
            onUpdate={async (id, name, imageUrl) => {
              const now = Date.now();
              await places.saveLocationAlbum({
                id,
                name,
                ...(imageUrl ? { imageUrl } : {}),
                createdAt: now,
                updatedAt: now,
              });
            }}
            onDelete={places.deleteLocationAlbum}
            onChanged={reload}
          />
        </>
      )}

      <ImageKitDiagnostics />

      <AccountPanel />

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
