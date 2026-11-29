import { useCallback, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import ApiStatus from "./pages/ApiStatus.jsx";
import Campaigns from "./pages/Campaigns.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import ValidateRedeem from "./pages/ValidateRedeem.jsx";
import Vouchers from "./pages/Vouchers.jsx";

export default function App() {
  const [toast, setToast] = useState(null);
  const [apiStatus, setApiStatus] = useState({ connected: false, data: null, checkedAt: null });
  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  return <Routes>
    <Route element={<Layout toast={toast} onDismissToast={() => setToast(null)} apiStatus={apiStatus} setApiStatus={setApiStatus} />}>
      <Route index element={<Dashboard apiStatus={apiStatus} />} />
      <Route path="campaigns" element={<Campaigns notify={notify} />} />
      <Route path="vouchers" element={<Vouchers notify={notify} />} />
      <Route path="validate" element={<ValidateRedeem notify={notify} />} />
      <Route path="api-status" element={<ApiStatus apiStatus={apiStatus} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>;
}
