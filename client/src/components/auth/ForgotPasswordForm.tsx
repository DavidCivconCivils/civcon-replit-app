import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

// Asks for an account email and requests a reset link. The server answers the same way
// whether or not the email exists, so this never reveals which accounts are registered.
export function ForgotPasswordForm({ defaultEmail = "" }: { defaultEmail?: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("sending");
    try {
      const response = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      });
      // The SPA catch-all would answer with HTML if the route were missing.
      const isJson = (response.headers.get("content-type") || "").includes("application/json");
      setStatus(response.ok && isJson ? "sent" : "error");
    } catch {
      setStatus("error");
    }
  };

  if (status === "sent") {
    return (
      <p className="mt-2 text-foreground" role="status">
        If that email is registered, a password reset link is on its way. The link expires in 1 hour.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2 text-left" aria-label="Request a password reset link">
      <Input
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        required
        aria-label="Account email"
      />
      <Button type="submit" variant="outline" className="w-full" disabled={status === "sending"}>
        {status === "sending" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Send reset link
      </Button>
      {status === "error" && (
        <p className="text-destructive" role="alert">Something went wrong sending the reset link. Please try again.</p>
      )}
    </form>
  );
}
