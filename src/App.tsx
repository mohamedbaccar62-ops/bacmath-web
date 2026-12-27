import { Navigate, Route, Routes } from 'react-router-dom';
import { CircleExclamationPoint } from 'lucide-react';
import { lazy, Suspense } from "react";
import Chat from '@/pages/Chat';
import Login from '@/pages/Login';
import ResetPassword from '@/pages/ResetPassword';
import ProtectedRoute from '@/components/ProtectedRoute';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fr } from '@/lib/fr';

const Teacher = lazy(() => import('@/pages/Teacher'));
const Account = lazy(() => import("@/pages/Account"));

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
        <div className="flex max-w-md items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-soft">
          <CircleExclamationPoint
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-slate-600"
          />
          <div>
            <h1 className="text-base font-semibold text-slate-900">{fr.config.missing}</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-800">
              {fr.config.missingDetail}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Chat />
          </ProtectedRoute>
        }
      />
      <Route
        path="/c/:conversationId"
        element={
          <ProtectedRoute>
            <Chat />
          </ProtectedRoute>
        }
      />
      <Route
        path="/account"
        element={
          <ProtectedRoute>
            <Suspense fallback={<p role="status" className="p-6">{fr.common.loading}</p>}><Account /></Suspense>
          </ProtectedRoute>
        }
      />
      <Route path="/prof" element={<ProtectedRoute><Suspense fallback={<p className="p-6">{fr.common.loading}</p>}><Teacher /></Suspense></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
