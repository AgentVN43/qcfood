import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Flag,
  LogOut,
  MapPin,
  Store,
  Trash2,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { ManagedList } from '@/components/ManagedList';
import { ReportedPlaces } from '@/components/ReportedPlaces';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { InitialAvatar } from '@/components/ui/initial-avatar';
import { Input } from '@/components/ui/input';
import * as db from '@/db/database';
import { useAuth } from '@/hooks/useAuth';
import { useDirectory } from '@/hooks/useDirectory';
import { cn } from '@/lib/utils';
import { clearNoteDrafts } from '@/lib/noteDraft';
import { groupNamed } from '@/lib/placeTypes';
import * as places from '@/services/placesService';
import * as profile from '@/services/profileService';
import { getReportedPlaces } from '@/services/reportsService';
import * as trips from '@/services/tripsService';
import type { Category, LocationAlbum, Tag } from '@/types';

const ROW =
  'flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary';
const CARD = 'divide-y divide-border/70 overflow-hidden rounded-2xl bg-surface shadow-card';

/** One line of the menu that opens a screen. */
function MenuLink({
  to,
  icon: Icon,
  label,
  count,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  count?: number | undefined;
}) {
  return (
    <Link to={to} className={ROW}>
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className="tabular text-xs text-muted-foreground">{count}</span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

/**
 * The username is how friends find you when they add you to a trip, so it is
 * claimed here once and shown read-only afterwards until "Đổi" is pressed.
 */
function UsernameField({
  current,
  onSaved,
}: {
  current: string | null;
  onSaved: (username: string) => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const problem = profile.validateUsername(draft);
    if (problem) return toast(problem, 'error');
    setSaving(true);
    try {
      const next = draft.trim().toLowerCase();
      await profile.setMyUsername(next);
      onSaved(next);
      setEditing(false);
      toast('Đã lưu username.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm">
          {current ? (
            <strong>@{current}</strong>
          ) : (
            <span className="text-muted-foreground">
              Chưa có username, bạn bè chưa tìm được bạn
            </span>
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
        Username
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
          Huỷ
        </Button>
      </div>
    </div>
  );
}

function ProfileCard() {
  const { user, role } = useAuth();
  const [me, setMe] = useState<profile.MyProfile | null | undefined>(undefined);

  useEffect(() => {
    profile
      .getMyProfile()
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  if (!user) return null;
  const email = user.email ?? '';
  const name = me?.displayName || me?.username || email.split('@')[0] || 'Bạn';

  return (
    <section className="space-y-3 rounded-2xl bg-surface p-4 shadow-card">
      <div className="flex items-center gap-3">
        <InitialAvatar name={name} className="h-14 w-14 text-xl" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{name}</h2>
          <p className="truncate text-sm text-muted-foreground">{email}</p>
        </div>
        {role && role !== 'user' && <Badge>{role}</Badge>}
      </div>
      {me && (
        <UsernameField
          current={me.username}
          onSaved={(username) => setMe({ ...me, username })}
        />
      )}
    </section>
  );
}

/** What this person has gathered so far; each number opens the list behind it. */
function MyNumbers({ revision }: { revision: number }) {
  const { data, savedIds, reload } = useDirectory();
  const [tripCount, setTripCount] = useState<number | null>(null);

  useEffect(() => {
    trips
      .getMyTrips()
      .then((list) => setTripCount(list.length))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (revision > 0) reload();
  }, [revision, reload]);

  const personal = data && !data.personalFailed;
  const stats = [
    { to: '/trips', label: 'Chuyến đi', value: tripCount },
    { to: '/saved', label: 'Muốn đi', value: personal ? savedIds.size : null },
    { to: '/saved?tab=visited', label: 'Đã đến', value: personal ? data.visits.length : null },
  ];
  return (
    <nav aria-label="Của bạn" className="grid grid-cols-3 gap-2.5">
      {stats.map(({ to, label, value }) => (
        <Link
          key={to}
          to={to}
          className="rounded-2xl bg-surface px-2 py-3 text-center shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="tabular block text-xl font-bold text-primary">{value ?? '–'}</span>
          <span className="block text-xs text-muted-foreground">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

/**
 * «Cá nhân», laid out as SCR-16: who you are, your numbers, then a menu. The
 * shared lists staff look after open as screens of their own (`?section=`): in
 * one page the dishes alone pushed the account out of sight.
 */
export function SettingsPage() {
  const { toast } = useToast();
  const { isStaff, role, configured, user, signOut } = useAuth();
  const [searchParams] = useSearchParams();
  const section = searchParams.get('section');
  const isAdmin = role === 'admin';

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationAlbum[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [reportCount, setReportCount] = useState<number | undefined>(undefined);
  const [confirmClear, setConfirmClear] = useState(false);
  /** Goes up when the device is cleared, so the numbers are read again. */
  const [revision, setRevision] = useState(0);

  const reload = useCallback(async () => {
    const [nextCategories, nextLocations, nextTags] = await Promise.all([
      places.getCategories(),
      places.getLocationAlbums(),
      places.getTags(),
    ]);
    setCategories(nextCategories);
    setLocations(nextLocations);
    setTags(nextTags);
  }, []);

  useEffect(() => {
    if (!isStaff) return;
    reload().catch(() => toast('Không tải được danh mục dùng chung.', 'error'));
    // Only a change of rights is a reason to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff]);

  useEffect(() => {
    // Read again on the way back from the list, where some were just handled.
    if (!isAdmin || section) return;
    getReportedPlaces()
      .then((items) => setReportCount(items.length))
      .catch(() => undefined);
  }, [isAdmin, section]);

  const handleClearAll = async () => {
    setConfirmClear(false);
    try {
      await db.clearAllLocalData();
      clearNoteDrafts();
      setRevision((n) => n + 1);
      if (isStaff) await reload();
      toast('Đã xoá dữ liệu trên máy.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xoá được dữ liệu.', 'error');
    }
  };

  const stamp = () => ({ createdAt: Date.now(), updatedAt: Date.now() });

  if (isAdmin && section === 'reports') {
    return (
      <div>
        <ScreenHeader title="Địa điểm bị báo lỗi" fallback="/settings" />
        <ReportedPlaces />
      </div>
    );
  }
  if (isStaff && section === 'tags') {
    return (
      <ManagedList
        title="Món"
        items={tags}
        addPlaceholder="Tên nhóm món mới (VD: Bún - Phở - Mỳ)"
        inUseMessage="Còn quán đang gắn món này — bỏ gắn trước rồi mới xoá được."
        onAdd={(name) => places.saveTag({ id: crypto.randomUUID(), name, ...stamp() })}
        onUpdate={(id, name) => places.saveTag({ id, name, ...stamp() })}
        onDelete={places.deleteTag}
        onChanged={reload}
      />
    );
  }
  if (isStaff && section === 'types') {
    // These are kinds of eating place. One named after another group would file
    // every hotel or bus station under «Ăn uống».
    const saveType = async (id: string, name: string) => {
      const group = groupNamed(name);
      if (group) {
        throw new Error(`«${group}» đã là một nhóm riêng. Ở đây chỉ thêm loại quán ăn.`);
      }
      await places.saveCategory({ id, name, ...stamp() });
    };
    return (
      <ManagedList
        title="Phân loại quán"
        items={categories}
        addPlaceholder="Tên phân loại mới (VD: Quán cóc)"
        inUseMessage="Không thể xoá phân loại này."
        onAdd={(name) => saveType(crypto.randomUUID(), name)}
        onUpdate={saveType}
        onDelete={places.deleteCategory}
        onChanged={reload}
      />
    );
  }
  if (isStaff && section === 'destinations') {
    const save = (id: string, name: string, imageUrl?: string) =>
      places.saveLocationAlbum({ id, name, ...(imageUrl ? { imageUrl } : {}), ...stamp() });
    return (
      <ManagedList
        title="Điểm đến"
        items={locations}
        addPlaceholder="Tên điểm đến mới (VD: Đà Lạt)"
        inUseMessage="Không thể xoá điểm đến này."
        withImageUrl
        imageUrlPlaceholder="Link ảnh đại diện điểm đến (tuỳ chọn)"
        onAdd={(name, imageUrl) => save(crypto.randomUUID(), name, imageUrl)}
        onUpdate={save}
        onDelete={places.deleteLocationAlbum}
        onChanged={reload}
      />
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Cá nhân</h1>

      {!configured && (
        <p className="rounded-2xl bg-destructive-soft p-3.5 text-sm text-destructive">
          Thiếu cấu hình Supabase (<code>VITE_SUPABASE_URL</code>,{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>) trong bản build này.
        </p>
      )}
      <ProfileCard />
      <MyNumbers revision={revision} />

      {isStaff && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Quản trị, dùng chung cho mọi người
          </h2>
          <div className={CARD}>
            {isAdmin && (
              <MenuLink
                to="?section=reports"
                icon={Flag}
                label="Địa điểm bị báo lỗi"
                count={reportCount}
              />
            )}
            <MenuLink to="?section=tags" icon={Utensils} label="Món" count={tags.length} />
            <MenuLink
              to="?section=types"
              icon={Store}
              label="Phân loại quán"
              count={categories.length}
            />
            <MenuLink
              to="?section=destinations"
              icon={MapPin}
              label="Điểm đến"
              count={locations.length}
            />
          </div>
        </section>
      )}

      <div className={CARD}>
        {user && (
          <button type="button" className={ROW} onClick={() => void signOut()}>
            <LogOut className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            Đăng xuất
          </button>
        )}
        <button
          type="button"
          className={cn(ROW, 'text-destructive')}
          onClick={() => setConfirmClear(true)}
        >
          <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          Xoá toàn bộ dữ liệu trên máy
        </button>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Xoá toàn bộ dữ liệu?"
        description={
          configured
            ? 'Xoá bản lưu để xem offline và ảnh đang chờ tải lên trên máy này. Dữ liệu trong tài khoản của bạn không bị ảnh hưởng.'
            : 'Toàn bộ địa điểm, phân loại và ảnh trên máy sẽ bị xoá vĩnh viễn.'
        }
        confirmLabel="Xoá tất cả"
        onConfirm={() => void handleClearAll()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
