import { useState, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Mail, Lock, Eye, EyeOff, Loader2, Gift, User, IndianRupee, Clock, Smartphone, Star, Wallet, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const ticker = [
  { icon: IndianRupee, text: "Earn ₹10 per approved task" },
  { icon: Clock, text: "Complete tasks in 30 minutes" },
  { icon: Wallet, text: "Withdraw earnings via UPI" },
  { icon: Gift, text: "Refer friends & earn ₹5 bonus" },
  { icon: Smartphone, text: "More devices = more earning" },
  { icon: Star, text: "Instant balance updates" },
  { icon: Users, text: "Growing community of earners" },
  { icon: IndianRupee, text: "No investment needed — 100% free" },
];

const features = [
  {
    icon: IndianRupee,
    title: "₹10 Per Task",
    desc: "Every approved task adds ₹10 directly to your balance.",
    color: "bg-green-100 text-green-600",
  },
  {
    icon: Clock,
    title: "Quick & Simple",
    desc: "Each task takes under 30 minutes. No experience needed.",
    color: "bg-blue-100 text-blue-600",
  },
  {
    icon: Wallet,
    title: "UPI Withdrawals",
    desc: "Withdraw your earnings anytime straight to your UPI ID.",
    color: "bg-purple-100 text-purple-600",
  },
  {
    icon: Gift,
    title: "Referral Bonus",
    desc: "Invite friends — earn ₹5 for each friend's first payout.",
    color: "bg-orange-100 text-orange-600",
  },
  {
    icon: Smartphone,
    title: "Multi-Device",
    desc: "Use multiple phones to complete more tasks every day.",
    color: "bg-pink-100 text-pink-600",
  },
  {
    icon: Star,
    title: "Leaderboard",
    desc: "Compete with other earners and rise to the top.",
    color: "bg-yellow-100 text-yellow-600",
  },
];

export default function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signIn, signUp } = useAuth();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();

  useEffect(() => {
    const params = new URLSearchParams(search);
    const ref = params.get("ref");
    if (ref) {
      localStorage.setItem("mail_rewards_ref", ref);
      setMode("signup");
    }
  }, [search]);

  const refCode = localStorage.getItem("mail_rewards_ref");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await signIn(email, password);
        if (error) throw error;
        setLocation("/");
      } else {
        const { error } = await signUp(email, password, fullName.trim() || undefined);
        if (error) throw error;
        toast({ title: "Account created!", description: "Check your email to verify your account, then sign in." });
        setMode("signin");
      }
    } catch (err: unknown) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Something went wrong",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top bar */}
      <header className="w-full flex items-center justify-between px-5 py-3 border-b border-border bg-card/95 backdrop-blur sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 bg-primary rounded-lg">
            <Mail className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-bold text-foreground text-base">Mail Rewards</span>
        </div>
        {mode === "signup" ? (
          <Button variant="outline" size="sm" onClick={() => setMode("signin")} data-testid="header-login-btn">
            Log In
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setMode("signup")} data-testid="header-signup-btn">
            Sign Up
          </Button>
        )}
      </header>

      {/* Scrolling ticker */}
      <div className="bg-primary/5 border-b border-primary/10 overflow-hidden py-2">
        <div className="flex animate-[marquee_28s_linear_infinite] whitespace-nowrap w-max">
          {[...ticker, ...ticker].map((item, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 mx-6 text-xs font-medium text-primary">
              <item.icon className="w-3.5 h-3.5 flex-shrink-0" />
              {item.text}
              <span className="mx-3 text-primary/30">•</span>
            </span>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center px-4 py-8 gap-10">
        {/* Hero + form */}
        <div className="w-full max-w-md">
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-primary rounded-2xl mb-4 shadow-md">
              <Mail className="w-7 h-7 text-primary-foreground" />
            </div>
            <h1 className="text-3xl font-bold text-foreground">
              {mode === "signup" ? "Start Earning Today" : "Welcome Back"}
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {mode === "signup"
                ? "Create an account and earn ₹10 per approved task"
                : "Sign in to access your tasks and earnings"}
            </p>
          </div>

          {mode === "signup" && refCode && (
            <div className="flex items-center gap-2 p-3 mb-4 bg-green-50 border border-green-200 rounded-lg">
              <Gift className="w-4 h-4 text-green-600 flex-shrink-0" />
              <p className="text-sm text-green-700">You were referred by a friend! Sign up to get started.</p>
            </div>
          )}

          <Card className="shadow-lg border-border/60">
            <CardHeader className="pb-4">
              <CardTitle className="text-xl">{mode === "signin" ? "Sign In" : "Sign Up"}</CardTitle>
              <CardDescription>
                {mode === "signin"
                  ? "Sign in to access your tasks and earnings"
                  : "Fill in your details to create your account"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="full-name">Full Name</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="full-name"
                        data-testid="input-full-name"
                        type="text"
                        placeholder="Your full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="email"
                      data-testid="input-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="password"
                      data-testid="input-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9 pr-9"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" data-testid="button-submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      {mode === "signin" ? "Signing in..." : "Creating account..."}
                    </>
                  ) : (
                    mode === "signin" ? "Sign In" : "Create Account"
                  )}
                </Button>
              </form>

              <div className="mt-5 text-center text-sm text-muted-foreground">
                {mode === "signin" ? (
                  <>
                    Don't have an account?{" "}
                    <button data-testid="link-toggle-mode" onClick={() => setMode("signup")} className="text-primary hover:underline font-medium">
                      Sign up
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button data-testid="link-toggle-mode" onClick={() => setMode("signin")} className="text-primary hover:underline font-medium">
                      Sign in
                    </button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Features highlights */}
        <div className="w-full max-w-2xl pb-6">
          <p className="text-center text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-5">
            Why Mail Rewards?
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {features.map(({ icon: Icon, title, desc, color }) => (
              <div key={title} className="bg-card border border-border rounded-xl p-4 flex flex-col gap-2 shadow-sm hover:shadow-md transition-shadow">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <p className="font-semibold text-sm text-foreground">{title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
