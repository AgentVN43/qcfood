import { useEffect, useState } from 'react';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { RevisitScoreSelector } from '@/components/RevisitScoreSelector';
import { ImageUploader, MAX_IMAGES } from '@/components/ImageUploader';
import { useToast } from '@/components/Toast';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import * as reviews from '@/services/reviewsService';
import type { NoteImage, Review, RevisitScore } from '@/types';

interface ReviewDrawerProps {
  placeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing?: Review;
  onSaved: () => void;
}

export function ReviewDrawer({ placeId, open, onOpenChange, existing, onSaved }: ReviewDrawerProps) {
  const { toast } = useToast();
  const online = useOnlineStatus();
  const [rating, setRating] = useState<RevisitScore | null>(null);
  const [comment, setComment] = useState('');
  const [keptImages, setKeptImages] = useState<NoteImage[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  // Prefill from the existing review whenever the drawer (re)opens. By id: a
  // background refresh hands over a new object, and must not wipe the typing.
  useEffect(() => {
    if (open) {
      setRating(existing?.rating ?? null);
      setComment(existing?.comment ?? '');
      setKeptImages(existing?.images ?? []);
      setNewFiles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing?.id]);

  const handleSave = async () => {
    if (rating === null) {
      toast('Hãy chọn mức quay lại.', 'error');
      return;
    }
    if (!online) {
      toast('Cần kết nối mạng để gửi đánh giá.', 'error');
      return;
    }
    setSaving(true);
    try {
      const uploaded = newFiles.length > 0 ? await reviews.uploadReviewImages(placeId, newFiles) : [];
      await reviews.saveReview({
        placeId,
        rating,
        comment: comment.trim(),
        images: [...keptImages, ...uploaded],
      });
      onOpenChange(false);
      onSaved();
      toast('Đã gửi đánh giá.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không gửi được đánh giá.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} busy={saving}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{existing ? 'Sửa đánh giá' : 'Đánh giá địa điểm'}</DrawerTitle>
          <DrawerDescription>Chia sẻ trải nghiệm của bạn về nơi này.</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 overflow-y-auto px-4">
          <RevisitScoreSelector value={rating} onChange={setRating} />
          <div className="space-y-1">
            <label htmlFor="review-comment" className="text-sm font-medium">
              Nhận xét
            </label>
            <Textarea
              id="review-comment"
              rows={3}
              placeholder="Món ngon, giá cả, không gian…"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </div>
          <ImageUploader
            existingImages={keptImages}
            newFiles={newFiles}
            onAddFiles={(files) =>
              setNewFiles((current) =>
                [...current, ...files].slice(0, Math.max(0, MAX_IMAGES - keptImages.length))
              )
            }
            onRemoveNewFile={(index) => setNewFiles((current) => current.filter((_, i) => i !== index))}
            onRemoveExisting={(imageId) =>
              setKeptImages((current) => current.filter((img) => img.id !== imageId))
            }
          />
        </div>
        <DrawerFooter>
          <Button disabled={saving} onClick={() => void handleSave()}>
            {saving ? 'Đang gửi…' : 'Gửi đánh giá'}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
