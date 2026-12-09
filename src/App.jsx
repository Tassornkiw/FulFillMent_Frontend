import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import OrdersPage from './features/orders/pages/OrdersPage';
import UsersPage from './features/user-management/pages/UsersPage';
import OrderIntegrationPage from './features/order-integration/pages/OrderIntegrationPage';
import Layout from './components/Layout';
import RolesPage from './features/user-management/pages/RolesPage';
import AdminRoute from './components/AdminRoute';
import { useEffect } from 'react';
import { APP_CONFIG } from './config/app';

function App() {
  useEffect(() => { document.title = APP_CONFIG.NAME; }, []);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />
        
        {/* Protected Routes inside Layout */}
        <Route element={<Layout />}>
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/order-integration" element={<OrderIntegrationPage />} />
          <Route element={<AdminRoute />}><Route path="/users" element={<UsersPage />} /><Route path="/roles" element={<RolesPage />} /></Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;

