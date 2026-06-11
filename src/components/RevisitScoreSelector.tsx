import { Button } from '@/components/ui/button';
import type { RevisitScore } from '@/types';

interface RevisitScoreSelectorProps {
  value: RevisitScore | null;
  onChange: (score: RevisitScore | null) => void;
}

const POSITIVE_SCORES: RevisitScore[] = [30, 50, 70, 100];

export function RevisitScoreSelector({ value, onChange }: RevisitScoreSelectorProps) {
  const wantsRevisit = value !== null && value > 0;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        Có quay lại không? <span className="text-destructive">*</span>
      </p>
      <div className="flex gap-2">
        <Button
          variant={value === 0 ? 'destructive' : 'outline'}
          className="flex-1"
          onClick={() => onChange(0)}
        >
          Không quay lại (0)
        </Button>
        <Button
          variant={wantsRevisit ? 'default' : 'outline'}
          className="flex-1"
          onClick={() => onChange(wantsRevisit ? value : 50)}
        >
          Có quay lại
        </Button>
      </div>
      {wantsRevisit && (
        <div className="flex gap-2" role="group" aria-label="Mức độ quay lại">
          {POSITIVE_SCORES.map((score) => (
            <Button
              key={score}
              size="sm"
              variant={value === score ? 'default' : 'outline'}
              className="flex-1"
              onClick={() => onChange(score)}
            >
              {score}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
