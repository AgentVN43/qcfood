import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Link2, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useLocalPreview } from '@/hooks/useLocalPreview';
import { readImageLink } from '@/lib/imageLink';
import type { NoteImage } from '@/types';

export const MAX_IMAGES = 3;

interface ImageUploaderProps {
  /** Images already saved on the note (with sync status). */
  existingImages: NoteImage[];
  /** Files selected in the form but not saved yet. */
  newFiles: File[];
  onAddFiles: (files: File[]) => void;
  onRemoveNewFile: (index: number) => void;
  onRemoveExisting?: (imageId: string) => void;
  onRetry?: (imageId: string) => void;
  /** Adds a picture from its web address; rejects with a message to show. */
  onAddLink?: (link: string) => Promise<void>;
  /** A link is being fetched: nothing else may take its place meanwhile. */
  addingLink?: boolean;
}

function LinkField({
  disabled,
  adding,
  onAdd,
}: {
  disabled: boolean;
  adding: boolean;
  onAdd: (link: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    if (disabled || adding || !text.trim()) return;
    const link = readImageLink(text);
    if (!link) {
      setError('Link ảnh phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    setError(null);
    try {
      await onAdd(link);
      setText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lấy được ảnh từ link này.');
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Input
          type="url"
          inputMode="url"
          className="min-w-0 flex-1"
          aria-label="Link ảnh"
          placeholder="Hoặc dán link ảnh"
          value={text}
          disabled={disabled || adding}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void add();
          }}
        />
        <Button
          variant="outline"
          disabled={disabled || adding || !text.trim()}
          onClick={() => void add()}
        >
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          {adding ? 'Đang lấy…' : 'Thêm link'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function syncBadge(image: NoteImage) {
  switch (image.syncStatus) {
    case 'uploaded':
      return <Badge variant="success">Đã upload</Badge>;
    case 'uploading':
      return (
        <Badge variant="warning">
          <Loader2 className="h-3 w-3 animate-spin" /> Đang upload
        </Badge>
      );
    case 'local_pending':
      return <Badge variant="warning">Chờ upload</Badge>;
    case 'failed':
      return <Badge variant="destructive">Lỗi upload</Badge>;
  }
}

function ExistingImageThumb({
  image,
  onRemove,
  onRetry,
}: {
  image: NoteImage;
  onRemove?: (imageId: string) => void;
  onRetry?: (imageId: string) => void;
}) {
  const localPreview = useLocalPreview(
    image.syncStatus !== 'uploaded' ? image.localImageId : undefined
  );
  const src = image.uploaded?.thumbnailUrl ?? localPreview;
  const retryable = image.syncStatus === 'local_pending' || image.syncStatus === 'failed';

  return (
    <div className="space-y-1" data-testid={`note-image-${image.syncStatus}`}>
      <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
        {src ? (
          <img src={src} alt="Ảnh địa điểm" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Camera className="h-6 w-6" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {syncBadge(image)}
        {retryable && onRetry && (
          <Button size="sm" variant="outline" aria-label="Thử lại" onClick={() => onRetry(image.id)}>
            <RefreshCw className="h-3.5 w-3.5" /> Thử lại
          </Button>
        )}
        {onRemove && (
          <Button
            size="sm"
            variant="ghost"
            aria-label="Xoá ảnh"
            onClick={() => onRemove(image.id)}
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        )}
      </div>
      {image.lastError && image.syncStatus === 'failed' && (
        <p className="text-xs text-destructive">{image.lastError}</p>
      )}
    </div>
  );
}

function NewFileThumb({
  file,
  index,
  onRemove,
}: {
  file: File;
  index: number;
  onRemove: (index: number) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="space-y-1" data-testid="new-image-preview">
      <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
        {url && <img src={url} alt={`Ảnh mới ${index + 1}`} className="h-full w-full object-cover" />}
      </div>
      <div className="flex items-center gap-1">
        <Badge variant="secondary">Sẽ upload khi lưu</Badge>
        <Button size="sm" variant="ghost" aria-label="Bỏ ảnh mới" onClick={() => onRemove(index)}>
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </Button>
      </div>
    </div>
  );
}

export function ImageUploader({
  existingImages,
  newFiles,
  onAddFiles,
  onRemoveNewFile,
  onRemoveExisting,
  onRetry,
  onAddLink,
  addingLink = false,
}: ImageUploaderProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const total = existingImages.length + newFiles.length;
  const remaining = MAX_IMAGES - total;

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list).slice(0, Math.max(0, remaining));
    if (files.length > 0) onAddFiles(files);
    if (cameraRef.current) cameraRef.current.value = '';
    if (galleryRef.current) galleryRef.current.value = '';
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Ảnh ({total}/{MAX_IMAGES})</p>
      {(existingImages.length > 0 || newFiles.length > 0) && (
        <div className="grid grid-cols-3 gap-2">
          {existingImages.map((image) => (
            <ExistingImageThumb
              key={image.id}
              image={image}
              onRemove={onRemoveExisting}
              onRetry={onRetry}
            />
          ))}
          {newFiles.map((file, index) => (
            <NewFileThumb
              key={`${file.name}-${index}`}
              file={file}
              index={index}
              onRemove={onRemoveNewFile}
            />
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          disabled={remaining <= 0 || addingLink}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera className="h-4 w-4" /> Chụp ảnh
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={remaining <= 0 || addingLink}
          onClick={() => galleryRef.current?.click()}
        >
          <ImagePlus className="h-4 w-4" /> Chọn ảnh
        </Button>
      </div>
      {onAddLink && (
        <LinkField disabled={remaining <= 0} adding={addingLink} onAdd={onAddLink} />
      )}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label="Chụp ảnh"
        onChange={(event) => handleFiles(event.target.files)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-label="Chọn ảnh từ thư viện"
        data-testid="gallery-input"
        onChange={(event) => handleFiles(event.target.files)}
      />
    </div>
  );
}
