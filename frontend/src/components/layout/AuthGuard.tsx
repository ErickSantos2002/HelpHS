import { lazy, Suspense } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Spinner } from "../ui";
import { useAuth } from "../../contexts/AuthContext";

/**
 * A landing é um chunk à parte: quem está logado nunca baixa o código dela
 * nem a fonte que ela usa.
 */
const LandingPage = lazy(() => import("../../pages/landing/LandingPage"));

/**
 * Protects all child routes. While the session is being restored
 * (isLoading), shows a full-screen spinner.
 *
 * Sem sessão:
 * - em `/` exatamente, mostra a landing (spec de 21/12/2026);
 * - nas outras rotas, manda para `/login`, guardando a rota pedida em
 *   `state.from`.
 *
 * Os guardas de dentro (`ReaceiteGuard`, `OnboardingGuard`) ficam no
 * `Outlet` e não mudam.
 */
export function AuthGuard() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-base">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    if (location.pathname === "/") {
      return (
        <Suspense fallback={<div className="min-h-screen bg-white" />}>
          <LandingPage />
        </Suspense>
      );
    }
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
