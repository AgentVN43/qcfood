import { describe, expect, it } from 'vitest';
import { reportProblem } from '@/lib/reportReasons';
import { groupReports, type ReportRow } from './reportsService';

const row = (place_id: string, reasons: string[], created_at: number, note = ''): ReportRow => ({
  place_id,
  reasons,
  note,
  created_at,
  places: { place_name: `Quán ${place_id}` },
});

describe('groupReports', () => {
  it('gathers reports per place, the most reported first', () => {
    const [first, second] = groupReports([
      row('b', ['spam'], 9),
      row('a', ['closed'], 1, 'Đã dọn đi'),
      row('a', ['wrong_name', 'closed'], 5),
    ]);
    expect(first).toEqual({
      placeId: 'a',
      placeName: 'Quán a',
      count: 2,
      reasons: [
        { id: 'closed', count: 2 },
        { id: 'wrong_name', count: 1 },
      ],
      notes: ['Đã dọn đi'],
      latestAt: 5,
    });
    expect(second?.placeId).toBe('b');
  });
});

describe('reportProblem', () => {
  it('needs a reason, and words when the reason is only «Khác»', () => {
    expect(reportProblem([], 'abc')).not.toBeNull();
    expect(reportProblem(['other'], '  ')).not.toBeNull();
    expect(reportProblem(['other'], 'sai giờ')).toBeNull();
    expect(reportProblem(['closed'], '')).toBeNull();
  });
});
