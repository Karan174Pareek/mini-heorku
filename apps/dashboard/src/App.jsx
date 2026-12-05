import React, { useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import Toast from './components/Toast';
import LoginPage from './pages/LoginPage';
import AppsListPage from './pages/AppsListPage';
import CreateAppPage from './pages/CreateAppPage';
import AppDetailPage from './pages/AppDetailPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-xs font-mono text-ink-muted">Verifying session...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <ErrorBoundary level="page">{children}</ErrorBoundary>;
}

function AppRoutes() {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
  }, []);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage onToast={showToast} />} />
        <Route path="/register" element={<LoginPage onToast={showToast} />} />
        <Route
          path="/apps"
          element={
            <ProtectedRoute>
              <AppsListPage onToast={showToast} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/apps/new"
          element={
            <ProtectedRoute>
              <CreateAppPage onToast={showToast} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/apps/:slug"
          element={
            <ProtectedRoute>
              <AppDetailPage onToast={showToast} />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/apps" replace />} />
      </Routes>
      {toast && <Toast message={toast.message} type={toast.type} onClose={clearToast} />}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
