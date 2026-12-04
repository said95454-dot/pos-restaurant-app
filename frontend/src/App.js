import React, { useState, useEffect } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import { AnimatePresence, motion } from "framer-motion";

import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";
import PrivacyPage from "@/pages/PrivacyPage";
import SupportPage from "@/pages/SupportPage";
import POSPage from "@/pages/POSPage";
import ProductsPage from "@/pages/ProductsPage";
import OrdersPage from "@/pages/OrdersPage";
import StatsPage from "@/pages/StatsPage";
import CashRegisterPage from "@/pages/CashRegisterPage";
import CashiersPage from "@/pages/CashiersPage";
import SettingsPage from "@/pages/SettingsPage";
import CustomerDisplayPage from "@/pages/CustomerDisplayPage";
import KitchenDisplayPage from "@/pages/KitchenDisplayPage";
import TablesPage from "@/pages/TablesPage";
import AppLayout from "@/components/AppLayout";
import Splash from "@/components/Splash";
import WelcomeSplash from "@/components/WelcomeSplash";
import DeviceGate from "@/components/DeviceGate";
import DeviceSetupPage from "@/pages/DeviceSetupPage";

const Protected = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Splash subtitle="Sincronizando..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <DeviceGate>{children}</DeviceGate>;
};

const PublicOnly = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Splash subtitle="Sincronizando..." />;
  if (isAuthenticated) return <Navigate to="/pos" replace />;
  return children;
};

const PageTransition = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    className="contents"
  >
    {children}
  </motion.div>
);

function AppRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Navigate to="/pos" replace />} />
        <Route path="/login" element={<PublicOnly><PageTransition><LoginPage /></PageTransition></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><PageTransition><RegisterPage /></PageTransition></PublicOnly>} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/forgot-password" element={<PublicOnly><PageTransition><ForgotPasswordPage /></PageTransition></PublicOnly>} />
        <Route path="/reset-password" element={<PublicOnly><PageTransition><ResetPasswordPage /></PageTransition></PublicOnly>} />

        <Route path="/device-setup" element={<Protected><DeviceSetupPage /></Protected>} />

        <Route element={<Protected><AppLayout /></Protected>}>
          <Route path="/pos" element={<POSPage />} />
          <Route path="/tables" element={<TablesPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/cash-register" element={<CashRegisterPage />} />
          <Route path="/cashiers" element={<CashiersPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Customer display: fullscreen, no sidebar/chrome. Requires restaurant auth but no cashier. */}
        <Route path="/display" element={<Protected><PageTransition><CustomerDisplayPage /></PageTransition></Protected>} />

        {/* Kitchen display: fullscreen KDS for the kitchen team. */}
        <Route path="/kitchen" element={<Protected><PageTransition><KitchenDisplayPage /></PageTransition></Protected>} />
      </Routes>
    </AnimatePresence>
  );
}

function App() {
  const [bootSplash, setBootSplash] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setBootSplash(false), 1400);
    return () => clearTimeout(t);
  }, []);
  // Safety net: a window closed mid-navigation can leave the whole page untappable
  useEffect(() => {
    const unlock = () => {
      if (document.body.style.pointerEvents !== 'none') return;
      setTimeout(() => {
        if (!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) {
          document.body.style.pointerEvents = '';
        }
      }, 400);
    };
    const mo = new MutationObserver(unlock);
    mo.observe(document.body, { attributes: true, attributeFilter: ['style'] });
    return () => mo.disconnect();
  }, []);

  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <AnimatePresence>
            {bootSplash && (
              <motion.div key="boot" exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
                <Splash subtitle="Inicializando…" />
              </motion.div>
            )}
          </AnimatePresence>
          <AppRoutes />
          <WelcomeSplash />
          <Toaster position="top-center" richColors theme="dark" />
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
