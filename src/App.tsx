import { Navigate, Route, Routes } from "react-router-dom";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import DriversPage from "./pages/DriversPage";
import LiveLocationPage from "./pages/LiveLocationPage";
import OrdersPage from "./pages/OrdersPage";
import StatsPage from "./pages/StatsPage";
import IssuesPage from "./pages/IssuesPage";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/dashboard/stats" element={<StatsPage />} />
      <Route path="/admin" element={<DashboardPage />} />
      <Route path="/dashboard/drivers" element={<DriversPage />} />
      <Route path="/dashboard/live-location" element={<LiveLocationPage />} />
      <Route path="/dashboard/orders" element={<OrdersPage />} />
      <Route path="/dashboard/issues" element={<IssuesPage />} />
      <Route path="/admin-alshahrani" element={<RegisterPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
