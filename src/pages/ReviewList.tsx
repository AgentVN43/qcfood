import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Badge } from '@/components/ui/badge';
import * as reviews from '@/services/reviewsService';
import type { Review } from '@/types';

function ratingLabel(rating: Review['rating']): string {
  if (rating === null) return 'Chưa chấm';
  return rating === 0 ? 'Không quay lại' : `Quay lại · ${rating} điểm`;
}

function ReviewItem({ review }: { review: Review }) {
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
          {review.images.map((image) => (
            <div key={image.id} className="aspect-square overflow-hidden rounded-lg bg-muted">
              {image.uploaded && (
                <img
                  src={image.uploaded.thumbnailUrl}
                  alt="Ảnh đánh giá"
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              )}
            </div>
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

  useEffect(() => {
    reviews
      .getReviewsByPlace(id)
      .then(setItems)
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div>
      <ScreenHeader title="Tất cả đánh giá" fallback={`/place/${id}`} />
      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Chưa có đánh giá nào.</p>
      ) : (
        <div className="space-y-3">
          {items.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </div>
      )}
    </div>
  );
}
