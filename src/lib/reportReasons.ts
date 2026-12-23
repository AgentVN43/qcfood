/** What can be wrong with a place. Ids are stored; labels are free to change. */
export const REPORT_REASONS = [
  { id: 'closed', label: 'Đã đóng cửa' },
  { id: 'wrong_name', label: 'Sai tên' },
  { id: 'wrong_location', label: 'Sai vị trí / link Maps' },
  { id: 'wrong_category', label: 'Sai phân loại / món' },
  { id: 'duplicate', label: 'Bị trùng' },
  { id: 'bad_photo', label: 'Ảnh không phù hợp' },
  { id: 'spam', label: 'Spam / không có thật' },
  { id: 'other', label: 'Khác' },
] as const;

export const REPORT_NOTE_MAX = 500;

export function reportReasonLabel(id: string): string {
  return REPORT_REASONS.find((r) => r.id === id)?.label ?? 'Khác';
}

/** A sentence saying what is missing, or null when the report can be sent. */
export function reportProblem(reasons: string[], note: string): string | null {
  if (reasons.length === 0) return 'Hãy chọn ít nhất một lý do.';
  if (reasons.length === 1 && reasons[0] === 'other' && !note.trim()) {
    return 'Hãy ghi rõ địa điểm này sai chỗ nào.';
  }
  return null;
}
