import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppLayout } from "@/components/AppLayout";
import { AdminRoute } from "@/components/AdminRoute";
import { lazy, Suspense } from "react";

// Cada tela é baixada só quando é aberta.
const Login = lazy(() => import("./pages/Login"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const SetPassword = lazy(() => import("./pages/SetPassword"));
const Index = lazy(() => import("./pages/Index"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Goals = lazy(() => import("./pages/Goals"));
const Integrations = lazy(() => import("./pages/Integrations"));
const Buyers = lazy(() => import("./pages/Buyers"));
const Coupons = lazy(() => import("./pages/Coupons"));
const Settings = lazy(() => import("./pages/Settings"));
const Sponsorship = lazy(() => import("./pages/Sponsorship"));
const Profile = lazy(() => import("./pages/Profile"));
const Logs = lazy(() => import("./pages/Logs"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Dados ficam válidos por 5 minutos: trocar de tela ou de aba do navegador não baixa tudo de novo.
// Leitura que falhou mesmo depois das novas tentativas: avisa em qualquer tela, para ninguém tomar número incompleto
// como real. Um aviso só por vez.
const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: () =>
      toast.error("Não foi possível carregar parte dos dados. Os números desta tela podem estar incompletos: atualize a página.", { id: "leitura-falhou", duration: 15000 }),
  }),
  defaultOptions: {
    queries: { staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false },
  },
});

const App = () => (
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={null}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/set-password" element={<SetPassword />} />
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<Index />} />
                <Route path="/comercial" element={<Dashboard pagina="comercial" />} />
                <Route path="/marketing" element={<Dashboard pagina="marketing" />} />
                <Route path="/goals" element={<AdminRoute><Goals /></AdminRoute>} />
                <Route path="/integrations" element={<AdminRoute><Integrations /></AdminRoute>} />
                <Route path="/compradores" element={<Buyers />} />
                <Route path="/cupons" element={<Coupons />} />
                <Route path="/patrocinios" element={<Sponsorship />} />
                <Route path="/settings" element={<AdminRoute><Settings /></AdminRoute>} />
                <Route path="/logs" element={<AdminRoute><Logs /></AdminRoute>} />
                <Route path="/perfil" element={<Profile />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
