import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { BarChart3, MessageSquare } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Badge } from '@/components/ui/badge';
import { ImageTile } from '@/components/ImageTile';
import { Lightbox } from '@/components/Lightbox';
import * as reviews from '@/services/reviewsService';
import type { Review } from '@/types';

/** How many recent reviews to show under the analytics module. */
const RECENT_LIMIT = 10;

function ratingLabel(rating: Review['rating']): string {
  if (rating === null) return 'Chưa chấm';
  return rating === 0 ? 'Không quay lại' : `Quay lại · ${rating} điểm`;
}

/** Placeholder for the upcoming analytics module (~50% of viewport height). */
function AnalyticsPlaceholder() {
  return (
    <div className="flex h-[50vh] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 text-center text-muted-foreground">
      <BarChart3 className="h-8 w-8" />
      <p className="text-sm font-medium">Phân tích đánh giá</p>
      <p className="text-xs">Biểu đồ &amp; thống kê sẽ sớm có ở đây.</p>
    </div>
  );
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
  // The review whose images are open in the lightbox, plus the tapped index.
  const [lightbox, setLightbox] = useState<{ review: Review; index: number } | null>(null);

  useEffect(() => {
    reviews
      .getReviewsByPlace(id)
      .then((all) =>
        setItems(
          [...all].sort((a, b) => b.createdAt - a.createdAt).slice(0, RECENT_LIMIT)
        )
      )
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div>
      <ScreenHeader title="Đánh giá" fallback={`/place/${id}`} />

      <div className="space-y-4">
        <AnalyticsPlaceholder />

        <div className="space-y-3">
          <h2 className="font-semibold">Đánh giá gần đây</h2>
          {loading ? (
            <p className="text-sm text-muted-foreground">Đang tải…</p>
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
