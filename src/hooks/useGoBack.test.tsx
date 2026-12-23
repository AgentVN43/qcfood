import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { useGoBack } from './useGoBack';

function Trip() {
  const goBack = useGoBack('/trips');
  return <button onClick={goBack}>Quay lại</button>;
}

const app = (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Link to="/trip">Mở</Link>} />
      <Route path="/trip" element={<Trip />} />
      <Route path="/trips" element={<p>Danh sách chuyến</p>} />
    </Routes>
  </BrowserRouter>
);

afterEach(() => window.history.replaceState(null, '', '/'));

describe('useGoBack', () => {
  it('stays in the app when a link from elsewhere opened this screen', async () => {
    // Some other page is behind us in the browser's history.
    window.history.pushState(null, '', '/trip');
    expect(window.history.length).toBeGreaterThan(1);
    render(app);
    await userEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(await screen.findByText('Danh sách chuyến')).toBeInTheDocument();
  });

  it('goes back when the app itself came from another screen', async () => {
    window.history.replaceState(null, '', '/');
    render(app);
    await userEvent.click(screen.getByText('Mở'));
    await userEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(await screen.findByText('Mở')).toBeInTheDocument();
  });
});
