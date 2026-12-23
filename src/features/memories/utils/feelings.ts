import type { Feeling } from '../services/memoriesService';

/** What someone thought of a photographed place, and how it is coloured. */
export const FEELINGS: readonly { id: Feeling; label: string; className: string }[] = [
  { id: 'revisit', label: 'Đáng quay lại', className: 'bg-success-soft text-success' },
  { id: 'ok', label: 'Bình thường', className: 'bg-surface-subtle text-foreground-soft' },
  { id: 'avoid', label: 'Né', className: 'bg-destructive-soft text-destructive' },
];

export const feelingOf = (id: Feeling | null) => FEELINGS.find((f) => f.id === id);
