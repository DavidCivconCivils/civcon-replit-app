import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardFooter, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { formatApiError } from "@/lib/queryClient";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { SessionExpiredHandler } from "@/components/layout/SessionExpiredHandler";
import { readLastCompany } from "@/providers/AuthProvider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type LoginCompany = { id: number; name: string };

const FEATURES = [
  "Manage construction projects",
  "Track suppliers and procurement",
  "Create purchase requisitions",
  "Process purchase orders",
];

function Logo({ className, stroke }: { className?: string; stroke: string }) {
  return (
    <svg width="120" height="40" viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-label="Civcon Office">
      <path d="M10 8H30C35.523 8 40 12.477 40 18V22C40 27.523 35.523 32 30 32H10C4.477 32 0 27.523 0 22V18C0 12.477 4.477 8 10 8Z" fill="currentColor"/>
      <path d="M15 16L15 24" stroke={stroke} strokeWidth="2" strokeLinecap="round"/>
      <path d="M20 16L20 24" stroke={stroke} strokeWidth="2" strokeLinecap="round"/>
      <path d="M25 16L25 24" stroke={stroke} strokeWidth="2" strokeLinecap="round"/>
      <path d="M45 12H50V28H45V12Z" fill="currentColor"/>
      <path d="M53 12H58V15C59 13 61 12 63 12C67 12 70 15 70 19V28H65V20C65 18 64 17 62 17C60 17 58 18 58 21V28H53V12Z" fill="currentColor"/>
      <path d="M72 12H77V15C78 13 80 12 82 12C84 12 86 13 87 15C88 13 91 12 93 12C97 12 100 15 100 19V28H95V20C95 18 94 17 92 17C90 17 89 18 89 21V28H84V20C84 18 83 17 81 17C79 17 77 18 77 21V28H72V12Z" fill="currentColor"/>
      <path d="M103 20C103 15 107 12 112 12C117 12 120 15 120 20C120 25 117 28 112 28C107 28 103 25 103 20ZM115 20C115 18 114 16 112 16C110 16 108 18 108 20C108 22 110 24 112 24C114 24 115 22 115 20Z" fill="currentColor"/>
    </svg>
  );
}

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const registerSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export default function Login() {
  const { isLoading, isAuthenticated, loginMutation, registerMutation } = useAuth();
  const [activeTab, setActiveTab] = useState<string>("login");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(null);
  const [, setLocation] = useLocation();

  // Companies to sign in to. The picker only appears when there is more than one.
  const { data: loginCompanies = [] } = useQuery<LoginCompany[]>({
    queryKey: ["/api/auth/companies"],
    queryFn: async () => {
      const res = await fetch("/api/auth/companies", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | undefined>(undefined);

  useEffect(() => {
    // If user is already authenticated, redirect to dashboard
    if (isAuthenticated) {
      setLocation("/dashboard");
    }
  }, [isAuthenticated, setLocation]);

  // Login form
  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  // Registration form
  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
      firstName: "",
      lastName: "",
    },
  });

  // Until the user picks a company, pre-select the one this email used last.
  const loginEmail = loginForm.watch("email");
  const effectiveCompanyId = useMemo(() => {
    if (loginCompanies.length === 0) return undefined;
    const preferred = selectedCompanyId ?? readLastCompany(loginEmail);
    return loginCompanies.some(c => c.id === preferred) ? preferred : loginCompanies[0].id;
  }, [loginCompanies, selectedCompanyId, loginEmail]);

  // Handle form submission
  const onLoginSubmit = (data: LoginFormValues) => {
    loginMutation.mutate({ ...data, companyId: effectiveCompanyId });
  };

  const onRegisterSubmit = (data: RegisterFormValues) => {
    registerMutation.mutate(data, {
      onSuccess: (result) => {
        setRegisteredMessage(
          result?.pendingApproval || !result?.message
            ? "Account created — an administrator must activate it before you can sign in."
            : result.message,
        );
        loginForm.setValue("email", data.email);
        registerForm.reset();
        setActiveTab("login");
      },
    });
  };
  
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-foreground">Loading authentication status...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col lg:flex-row">
      <SessionExpiredHandler />

      {/* Brand panel (desktop) */}
      <aside className="relative hidden lg:flex lg:w-[45%] flex-col overflow-hidden bg-[hsl(222_30%_12%)] text-white p-12 xl:p-16">
        <div className="pointer-events-none absolute -left-24 -bottom-24 h-80 w-80 rounded-full bg-primary/50 blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-1/3 h-56 w-56 rounded-full bg-violet-500/20 blur-3xl" />
        <Logo className="text-white relative" stroke="hsl(222 30% 12%)" />
        <div className="relative my-auto">
          <h1 className="text-3xl xl:text-4xl font-bold leading-tight">
            Procurement,<br />without the paperwork.
          </h1>
          <ul className="mt-8 space-y-3 text-slate-300">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-primary" />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">&copy; {new Date().getFullYear()} Civcon Office. All rights reserved.</p>
      </aside>

      {/* Form panel */}
      <main className="relative flex-1 flex flex-col items-center justify-center overflow-hidden p-4 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-primary/25 blur-3xl" />
        <div className="pointer-events-none absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl" />

        <Logo className="lg:hidden text-primary relative mb-6" stroke="white" />

        <div className="glass-island !rounded-3xl relative w-full max-w-md p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-foreground">
            {activeTab === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {activeTab === "login" ? "Sign in to Civcon Office" : "Request access to Civcon Office"}
          </p>

          <Tabs defaultValue="login" value={activeTab} onValueChange={setActiveTab} className="mt-5">
            <TabsList className="grid w-full grid-cols-2 h-11 rounded-full p-1">
              <TabsTrigger value="login" className="rounded-full">Login</TabsTrigger>
              <TabsTrigger value="register" className="rounded-full">Register</TabsTrigger>
            </TabsList>

            {/* Login Form */}
            <TabsContent value="login" className="mt-4">
              <Form {...loginForm}>
                <form
                  onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                  className="space-y-4"
                >
                  {registeredMessage && (
                    <Alert className="border-green-500" data-testid="alert-registration-pending">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <AlertTitle>Account created</AlertTitle>
                      <AlertDescription>{registeredMessage}</AlertDescription>
                    </Alert>
                  )}
                  {loginMutation.isError && (
                    <Alert variant="destructive" data-testid="alert-login-error">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Sign in failed</AlertTitle>
                      <AlertDescription>
                        {formatApiError(loginMutation.error, "Invalid email or password")}
                      </AlertDescription>
                    </Alert>
                  )}
                  {loginCompanies.length > 1 && (
                    <div className="space-y-2">
                      <label htmlFor="login-company" className="text-sm font-medium leading-none">
                        Company
                      </label>
                      <Select
                        value={effectiveCompanyId ? String(effectiveCompanyId) : undefined}
                        onValueChange={(value) => setSelectedCompanyId(Number(value))}
                      >
                        <SelectTrigger id="login-company" className="h-11 rounded-xl bg-background/60" data-testid="select-login-company">
                          <SelectValue placeholder="Choose a company" />
                        </SelectTrigger>
                        <SelectContent>
                          {loginCompanies.map(company => (
                            <SelectItem key={company.id} value={String(company.id)}>
                              {company.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <FormField
                    control={loginForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input
                            className="h-11 rounded-xl bg-background/60"
                            placeholder="your.email@example.com"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={loginForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <Input
                            className="h-11 rounded-xl bg-background/60"
                            type="password"
                            placeholder="••••••••"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="submit"
                    className="w-full h-11 rounded-full shadow-lg shadow-primary/30"
                    disabled={loginMutation.isPending}
                  >
                    {loginMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      "Sign In"
                    )}
                  </Button>
                </form>
              </Form>
            </TabsContent>

            {/* Register Form */}
            <TabsContent value="register" className="mt-4">
              <Form {...registerForm}>
                <form
                  onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
                  className="space-y-4"
                >
                  <p className="text-sm text-muted-foreground">
                    New accounts must be activated by an administrator before you can sign in.
                  </p>
                  <FormField
                    control={registerForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input
                            className="h-11 rounded-xl bg-background/60"
                            placeholder="your.email@example.com"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={registerForm.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>First Name</FormLabel>
                          <FormControl>
                            <Input className="h-11 rounded-xl bg-background/60" placeholder="John" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Last Name</FormLabel>
                          <FormControl>
                            <Input className="h-11 rounded-xl bg-background/60" placeholder="Doe" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={registerForm.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Password</FormLabel>
                        <FormControl>
                          <Input
                            className="h-11 rounded-xl bg-background/60"
                            type="password"
                            placeholder="••••••••"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="submit"
                    className="w-full h-11 rounded-full shadow-lg shadow-primary/30"
                    disabled={registerMutation.isPending}
                  >
                    {registerMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating account...
                      </>
                    ) : (
                      "Create Account"
                    )}
                  </Button>
                </form>
              </Form>
            </TabsContent>
          </Tabs>

          <div className="mt-6 text-center text-sm text-muted-foreground">
            {activeTab === "login" ? (
              <div className="space-y-2">
                <div>
                  Don't have an account?{" "}
                  <button
                    className="text-primary font-medium hover:underline"
                    onClick={() => setActiveTab("register")}
                    type="button"
                  >
                    Register
                  </button>
                </div>
                <div>
                  <button
                    className="text-primary font-medium hover:underline"
                    onClick={() => setShowForgotPassword((v) => !v)}
                    type="button"
                    aria-expanded={showForgotPassword}
                  >
                    Forgot your password?
                  </button>
                  {showForgotPassword && <ForgotPasswordForm defaultEmail={loginForm.getValues("email")} />}
                </div>
              </div>
            ) : (
              <span>
                Already have an account?{" "}
                <button
                  className="text-primary font-medium hover:underline"
                  onClick={() => setActiveTab("login")}
                  type="button"
                >
                  Login
                </button>
              </span>
            )}
          </div>
        </div>

        <p className="relative mt-6 text-xs text-muted-foreground lg:hidden">
          &copy; {new Date().getFullYear()} Civcon Office. All rights reserved.
        </p>
      </main>
    </div>
  );
}
