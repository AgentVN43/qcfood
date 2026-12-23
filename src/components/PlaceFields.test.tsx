import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlaceIdentityFields, type PlaceIdentity } from './PlaceFields';

vi.mock('@/services/placesService', () => ({
  getCategories: async () => [
    { id: 'local', name: 'Quán ăn địa phương', createdAt: 0, updatedAt: 0 },
    { id: 'cat-cafe', name: 'Cafe', createdAt: 0, updatedAt: 0 },
  ],
  getLocationAlbums: async () => [],
}));

function Form({ isNew, categoryId }: { isNew: boolean; categoryId: string }) {
  const [value, setValue] = useState<PlaceIdentity>({
    placeName: '',
    mapsUrl: '',
    coords: null,
    group: 'food',
    categoryId,
    destinationId: '',
  });
  return (
    <>
      <PlaceIdentityFields value={value} onChange={setValue} isNew={isNew} />
      <output>{value.categoryId}</output>
    </>
  );
}

const saved = () => screen.getByText(/^(local|cat-|type-)/, { selector: 'output' }).textContent;

describe('PlaceIdentityFields type', () => {
  it('starts a new food place on a type that exists, also after changing group and back', async () => {
    const user = userEvent.setup();
    render(<Form isNew categoryId="cat-quan-coc" />);
    await waitFor(() => expect(saved()).toBe('local'));
    await user.click(screen.getByRole('button', { name: 'Lưu trú' }));
    expect(saved()).toBe('type-stay');
    await user.click(screen.getByRole('button', { name: 'Ăn uống' }));
    await waitFor(() => expect(saved()).toBe('local'));
  });

  it('keeps a type someone chose, and never re-sorts an existing place', async () => {
    const { unmount } = render(<Form isNew categoryId="cat-cafe" />);
    await screen.findByText('Quán ăn địa phương');
    expect(saved()).toBe('cat-cafe');
    unmount();
    render(<Form isNew={false} categoryId="cat-quan-coc" />);
    await screen.findByText('Quán ăn địa phương');
    expect(saved()).toBe('cat-quan-coc');
  });
});
