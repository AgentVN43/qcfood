import { Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { ToastProvider } from '@/components/Toast';
import { DashboardPage } from '@/pages/Dashboard';
import { AddNotePage } from '@/pages/AddNote';
import { EditNotePage } from '@/pages/EditNote';
import { SettingsPage } from '@/pages/Settings';

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/add" element={<AddNotePage />} />
          <Route path="/note/:id/edit" element={<EditNotePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}
