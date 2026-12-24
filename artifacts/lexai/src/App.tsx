import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useAuth } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter, Redirect, Link } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { ShieldCheck, Scale, Sparkles, ArrowLeft } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrandLogo } from "@/components/lexai/BrandLogo";
import { AiOrb } from "@/components/lexai/AiOrb";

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

if (!clerkPubKey || clerkPubKey.endsWith("...")) {
  throw new Error(
    "Missing or placeholder VITE_CLERK_PUBLISHABLE_KEY. Configure a valid Clerk publishable key in your environment."
  );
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

function AuthShell({ children, mode }: { children: React.ReactNode; mode: "sign-in" | "sign-up" }) {
  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-2 bg-background">
      {/* Left Brand Showcase (Desktop) */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-slate-950 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(99,102,241,0.22),transparent_60%),radial-gradient(ellipse_at_bottom_left,rgba(16,185,129,0.12),transparent_60%)] pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/">
            <BrandLogo theme="dark" size="lg" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to overview
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-8 my-auto">
          <AiOrb size="md" active />
          <div className="space-y-4">
            <h1 className="font-serif text-4xl font-medium tracking-tight leading-[1.15] text-white">
              {mode === "sign-in"
                ? "Welcome back to your legal workspace."
                : "Legal intelligence, built for decisive teams."}
            </h1>
            <p className="text-slate-300 text-base leading-relaxed">
              Draft tailored agreements, inspect contract risk with clause-level redlines, and research Indian statutes with verified citations.
            </p>
          </div>

          <div className="space-y-3.5 pt-2 border-t border-white/10">
            {[
              { icon: Sparkles, text: "Citation-grounded Indian legal research & RAG" },
              { icon: Scale, text: "Automated risk flagging & negotiation redlines" },
              { icon: ShieldCheck, text: "Isolated user workspace secured via Clerk JWT" },
            ].map((item, idx) => (
              <div key={idx} className="flex items-center gap-3 text-sm text-slate-300">
                <div className="w-7 h-7 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
                  <item.icon className="w-3.5 h-3.5 text-indigo-300" />
                </div>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          &copy; {new Date().getFullYear()} LexAI. AI legal workspace — not a substitute for qualified legal counsel.
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8 relative lex-ambient-glow">
        <div className="lg:hidden mb-8 flex items-center justify-between w-full max-w-md">
          <Link to="/">
            <BrandLogo size="md" />
          </Link>
          <Link to="/" className="text-xs font-medium text-slate-500 hover:text-slate-900">
            Home
          </Link>
        </div>
        <div className="w-full max-w-md z-10">{children}</div>
      </div>
    </div>
  );
}

function SignInPage() {
  return (
    <AuthShell mode="sign-in">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </AuthShell>
  );
}

function SignUpPage() {
  return (
    <AuthShell mode="sign-up">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </AuthShell>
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

function AuthTokenProvider({ children }: { children: React.ReactNode }) {
  const { getToken, isLoaded } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const tokenGetterRef = useRef(async () => {
    try {
      return await getTokenRef.current();
    } catch (err) {
      console.error("Failed to get Clerk token", err);
      return null;
    }
  });

  // Register synchronously so child queries never race ahead without a Bearer token
  setAuthTokenGetter(tokenGetterRef.current);

  useEffect(() => {
    // Re-register on mount so React StrictMode double-effect cycles keep the getter active
    setAuthTokenGetter(tokenGetterRef.current);
    return () => setAuthTokenGetter(null);
  }, []);

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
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
      <AuthTokenProvider>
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
      </AuthTokenProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <WouterRouter base={basePath}>
        <ClerkProviderWithRoutes />
      </WouterRouter>
    </MotionConfig>
  );
}

export default App;