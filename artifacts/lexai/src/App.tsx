import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useAuth } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import LandingPage from "@/pages/LandingPage";
import Dashboard from "@/pages/Dashboard";
import Documents from "@/pages/Documents";
import DocumentWizard from "@/pages/DocumentWizard";
import DocumentDetail from "@/pages/DocumentDetail";
import Subscription from "@/pages/Subscription";
import Settings from "@/pages/Settings";
import AskLexAI from "@/pages/AskLexAI";
import ClauseExplainer from "@/pages/ClauseExplainer";
import NegotiationAssistant from "@/pages/NegotiationAssistant";
import ContractsList from "@/pages/contracts/ContractsList";
import ContractUpload from "@/pages/contracts/ContractUpload";
import ContractDetail from "@/pages/contracts/ContractDetail";
import NotFound from "@/pages/not-found";
import AppLayout from "@/components/layout/AppLayout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl = undefined; // Disable proxy for local development
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(243, 75%, 59%)", // Indigo 600
    colorText: "hsl(222 47% 11%)",
    colorTextOnPrimaryBackground: "white",
    colorBackground: "white",
    colorInputBackground: "white",
    colorInputText: "hsl(222 47% 11%)",
    fontFamily: "Inter, sans-serif",
    borderRadius: "0.5rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[440px] max-w-full overflow-hidden shadow-2xl border border-slate-100",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-2xl font-bold text-slate-900 tracking-tight",
    headerSubtitle: "text-sm text-slate-500",
    socialButtonsBlockButtonText: "text-sm font-medium text-slate-700",
    formFieldLabel: "text-sm font-medium text-slate-900",
    footerActionLink: "text-sm font-medium text-indigo-600 hover:text-indigo-700",
    footerActionText: "text-sm text-slate-500",
    dividerText: "text-xs text-slate-400",
    identityPreviewEditButton: "text-sm font-medium text-indigo-600 hover:text-indigo-700",
    formFieldSuccessText: "text-sm text-emerald-600",
    alertText: "text-sm text-red-600",
    logoBox: "mb-6 flex justify-center",
    logoImage: "h-12 w-auto",
    socialButtonsBlockButton: "border border-slate-200 bg-white hover:bg-slate-50 transition-colors",
    formButtonPrimary: "bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors shadow-sm",
    formFieldInput: "bg-white border-slate-200 text-slate-900 rounded-lg focus:ring-indigo-600 focus:border-indigo-600",
    footerAction: "mt-6",
    dividerLine: "bg-slate-100",
    alert: "bg-red-50 border-red-200",
    otpCodeFieldInput: "border-slate-200 focus:ring-indigo-600",
    formFieldRow: "mb-4",
    main: "px-8 py-6",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-12">
      <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-30 pointer-events-none" />
      <div className="z-10 w-full max-w-md">
        <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
      </div>
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-12">
      <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-30 pointer-events-none" />
      <div className="z-10 w-full max-w-md">
        <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
      </div>
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
if (apiBaseUrl) {
  setBaseUrl(apiBaseUrl);
}

function AuthTokenProvider() {
  const { getToken } = useAuth();
  
  useEffect(() => {
    setAuthTokenGetter(async () => {
      try {
        return await getToken();
      } catch (err) {
        console.error("Failed to get Clerk token", err);
        return null;
      }
    });
    return () => setAuthTokenGetter(null);
  }, [getToken]);

  return null;
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <LandingPage />
      </Show>
    </>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <>
      <Show when="signed-in">
        <AppLayout>
          <Component />
        </AppLayout>
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <AuthTokenProvider />
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            
            <Route path="/dashboard"><ProtectedRoute component={Dashboard} /></Route>
            <Route path="/ask"><ProtectedRoute component={AskLexAI} /></Route>
            <Route path="/explain"><ProtectedRoute component={ClauseExplainer} /></Route>
            <Route path="/clause-explainer"><ProtectedRoute component={ClauseExplainer} /></Route>
            <Route path="/negotiate"><ProtectedRoute component={NegotiationAssistant} /></Route>
            <Route path="/contracts"><ProtectedRoute component={ContractsList} /></Route>
            <Route path="/contracts/review"><ProtectedRoute component={ContractUpload} /></Route>
            <Route path="/contracts/:id"><ProtectedRoute component={ContractDetail} /></Route>
            <Route path="/documents"><ProtectedRoute component={Documents} /></Route>
            <Route path="/documents/new"><ProtectedRoute component={DocumentWizard} /></Route>
            <Route path="/documents/:id"><ProtectedRoute component={DocumentDetail} /></Route>
            <Route path="/subscription"><ProtectedRoute component={Subscription} /></Route>
            <Route path="/settings"><ProtectedRoute component={Settings} /></Route>
            
            <Route component={NotFound} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;