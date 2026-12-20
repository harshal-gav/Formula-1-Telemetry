"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Activity, AlertCircle, ShieldCheck, Zap } from "lucide-react";
import { SEASON_YEAR } from "@/lib/season";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/dashboard";
  const isProIntent =
    redirectUrl.includes("checkout") ||
    redirectUrl.includes("/pricing") ||
    redirectUrl.startsWith("/pro");

  const { signUpWithEmail, signInWithGoogle, user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.push(redirectUrl);
    }
  }, [user, redirectUrl, router]);

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      await signUpWithEmail(email, password, name);
      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || "Failed to create account.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || "Failed to sign up with Google.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-zinc-800 bg-carbon-900 shadow-2xl">
      <CardHeader className="text-center space-y-2">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-racing-red to-red-800 flex items-center justify-center mx-auto shadow-md shadow-racing-red/20">
          <Activity className="w-5 h-5 text-white" />
        </div>
        <CardTitle className="text-2xl font-black text-white tracking-tight uppercase">
          {isProIntent ? `Claim ${SEASON_YEAR} Pro Access` : "Create Free Account"}
        </CardTitle>
        <CardDescription className="text-xs text-zinc-400">
          {isProIntent
            ? "Create your account in seconds to launch Pro checkout."
            : "Join the paddock to access Grand Prix analytics, standings, and upgrade to Pro."}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {isProIntent && (
          <div className="p-3 rounded-xl border border-racing-red/40 bg-racing-red/10 space-y-1.5 text-xs">
            <div className="flex items-center justify-between font-mono">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                {SEASON_YEAR} F1 Pro Pass
              </span>
              <span className="text-amber-300 font-bold">$9.99/mo</span>
            </div>
            <p className="text-[11px] text-zinc-300">
              All 6 telemetry tools unlocked across all 24 Grands Prix + 10 Sprints.
            </p>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Apple Pay / Google Pay / Card • Instant access • Cancel anytime</span>
            </div>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={handleGoogleSignup}
          disabled={loading}
          className="w-full text-xs font-semibold py-5 gap-2 border-zinc-700 bg-carbon-950 hover:bg-zinc-800 text-white"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Continue with Google</span>
        </Button>

        <div className="relative flex items-center justify-center my-4">
          <span className="w-full border-t border-zinc-800" />
          <span className="bg-carbon-900 px-2 text-[11px] text-zinc-500 uppercase font-mono absolute">
            or credentials
          </span>
        </div>

        <form onSubmit={handleEmailSignup} className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-zinc-400 uppercase">Your Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ayrton Senna"
              className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-racing-red font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-mono text-zinc-400 uppercase">Email address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-racing-red font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-mono text-zinc-400 uppercase">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-racing-red font-mono"
            />
          </div>

          <Button
            type="submit"
            variant="racing"
            disabled={loading}
            className="w-full text-xs font-bold py-5 mt-2"
          >
            {loading ? "Creating Account..." : "Create Account"}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t border-zinc-800/80 pt-4 text-xs text-zinc-400">
        <span>Already registered? </span>
        <Link href={`/login?redirect=${encodeURIComponent(redirectUrl)}`} className="text-racing-red hover:underline ml-1 font-bold">
          Sign In
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function SignupPage() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16">
      <Suspense fallback={<div className="text-xs font-mono text-zinc-500">Loading registration...</div>}>
        <SignupForm />
      </Suspense>
    </div>
  );
}
