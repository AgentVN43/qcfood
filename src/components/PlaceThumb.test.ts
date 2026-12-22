import { describe, expect, it } from 'vitest';
import { pickThumbImage } from './PlaceThumb';
import type { NoteImage } from '@/types';

const base = { noteId: 'note-1', createdAt: 0, updatedAt: 0 };

const uploaded = (id: string): NoteImage => ({
  ...base,
  id,
  syncStatus: 'uploaded',
  uploaded: {
    fileId: `f-${id}`,
    url: `https://ik.test/${id}.jpg`,
    thumbnailUrl: `https://ik.test/${id}-thumb.jpg`,
    name: `${id}.jpg`,
    size: 1024,
    uploadedAt: 0,
  },
});

const pending = (id: string): NoteImage => ({
  ...base,
  id,
  syncStatus: 'local_pending',
  localImageId: `local-${id}`,
});

describe('pickThumbImage', () => {
  it('has nothing to show for a place with no images', () => {
    expect(pickThumbImage([])).toEqual({});
  });

  it('uses the uploaded thumbnail', () => {
    expect(pickThumbImage([uploaded('a')])).toEqual({
      uploadedUrl: 'https://ik.test/a-thumb.jpg',
    });
  });

  it('falls back to a photo still waiting to upload', () => {
    expect(pickThumbImage([pending('b')])).toEqual({ localId: 'local-b' });
  });

  it('prefers an uploaded photo over a pending one, whatever the order', () => {
    // The uploaded copy is the one everyone else can see; showing the local one
    // would make the same list look different to each member of a trip.
    expect(pickThumbImage([pending('b'), uploaded('a')])).toEqual({
      uploadedUrl: 'https://ik.test/a-thumb.jpg',
    });
  });

  it('ignores a pending image that has no local blob to draw', () => {
    const orphan: NoteImage = { ...base, id: 'c', syncStatus: 'failed' };
    expect(pickThumbImage([orphan])).toEqual({});
  });

  it('takes the first uploaded image when there are several', () => {
    expect(pickThumbImage([uploaded('a'), uploaded('z')])).toEqual({
      uploadedUrl: 'https://ik.test/a-thumb.jpg',
    });
  });
});
