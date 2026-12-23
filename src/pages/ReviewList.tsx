import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { MessageSquare } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { LoadFailed } from '@/components/LoadFailed';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { ImageTile } from '@/components/ImageTile';
import { Lightbox } from '@/components/Lightbox';
import * as reviews from '@/services/reviewsService';
import type { Review } from '@/types';

function ratingLabel(rating: Review['rating']): string {
  if (rating === null) return 'Chưa chấm';
  return rating === 0 ? 'Không quay lại' : `Quay lại · ${rating} điểm`;
}

function ReviewItem({
  review,
  onImageClick,
}: {
  review: Review;
  onImageClick: (index: number) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{review.reviewerName}</span>
        <Badge variant={review.rating === 0 ? 'destructive' : 'success'}>
          {ratingLabel(review.rating)}
        </Badge>
      </div>
      {review.comment && <p className="whitespace-pre-wrap text-sm">{review.comment}</p>}
      {review.images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {review.images.map((image, i) => (
            <ImageTile
              key={image.id}
              image={image}
              alt="Ảnh đánh giá"
              onClick={() => onImageClick(i)}
            />
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{format(review.createdAt, 'dd/MM/yyyy')}</p>
    </div>
  );
}

export function ReviewListPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [items, setItems] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // The review whose images are open in the lightbox, plus the tapped index.
  const [lightbox, setLightbox] = useState<{ review: Review; index: number } | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    reviews
      .getReviewsByPlace(id)
      .then((all) => setItems([...all].sort((a, b) => b.createdAt - a.createdAt)))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [id]);
  useEffect(load, [load]);

  return (
    <div>
      <ScreenHeader title="Đánh giá" fallback={`/place/${id}`} />

      <div className="space-y-3">
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : failed ? (
          <LoadFailed what="đánh giá" onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Chưa có đánh giá nào" />
        ) : (
          items.map((review) => (
            <ReviewItem
              key={review.id}
              review={review}
              onImageClick={(index) => setLightbox({ review, index })}
            />
          ))
        )}
      </div>

      {lightbox && (
        <Lightbox
          images={lightbox.review.images}
          startIndex={lightbox.index}
          caption={
            <span>
              <strong>{lightbox.review.reviewerName}</strong> · {ratingLabel(lightbox.review.rating)}
            </span>
          }
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
