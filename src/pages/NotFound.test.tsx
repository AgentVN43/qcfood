import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';

it('says so when no screen answers to the address, instead of a blank page', async () => {
  render(
    <MemoryRouter initialEntries={['/invite']}>
      <App />
    </MemoryRouter>
  );
  expect(await screen.findByText('Không tìm thấy trang này')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Về trang chủ' })).toBeInTheDocument();
});
