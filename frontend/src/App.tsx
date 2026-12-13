import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppLayout } from "@/components/AppLayout";
import { DashboardPage } from "@/pages/DashboardPage";
import { MuscleGroupPage } from "@/pages/MuscleGroupPage";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PartnersPage } from "@/pages/PartnersPage";
import { PartnerDetailPage } from "@/pages/PartnerDetailPage";
import { PartnerComparisonPage } from "@/pages/PartnerComparisonPage";

const groupSlugs = ["shoulders", "back", "arms", "chest", "core", "legs"];

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="dashboard" element={<Navigate to="/" replace />} />
              <Route path="groups" element={<Navigate to="/groups/chest" replace />} />
              <Route path="groups/:slug" element={<MuscleGroupPage />} />
              <Route path="partners" element={<PartnersPage />} />
              <Route
                path="partners/:partnerId/comparison"
                element={<PartnerComparisonPage />}
              />
              <Route path="partners/:partnerId" element={<PartnerDetailPage />} />

              {groupSlugs.map((slug) => (
                <Route
                  key={slug}
                  path={slug}
                  element={<Navigate to={`/groups/${slug}`} replace />}
                />
              ))}

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
