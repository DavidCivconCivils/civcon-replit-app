import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

const schema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string().min(8, "Password must be at least 8 characters"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type FormValues = z.infer<typeof schema>;

export default function ResetPassword() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<"idle" | "pending" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const token = useMemo(() => new URLSearchParams(window.location.search).get("token") || "", []);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const onSubmit = async (data: FormValues) => {
    try {
      setStatus("pending");
      const res = await apiRequest("POST", "/api/reset-password/confirm", {
        token,
        newPassword: data.newPassword,
      });
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("The reset service isn't available right now. Please try again later.");
      }
      if (res.ok) {
        setStatus("success");
        setTimeout(() => setLocation("/login"), 2500);
      } else {
        const err = await res.json();
        throw new Error(err.message || "Failed to reset password");
      }
    } catch (e: any) {
      // apiRequest throws "<status>: <body>" — pull the server message out of the JSON body
      let msg = "Something went wrong. Please request a new reset link.";
      const raw = String(e?.message || "");
      const jsonStart = raw.indexOf("{");
      if (jsonStart !== -1) {
        try { msg = JSON.parse(raw.slice(jsonStart)).message || msg; } catch { /* keep default */ }
      } else if (raw) {
        msg = raw;
      }
      setErrorMessage(msg);
      setStatus("error");
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Set a new password</CardTitle>
          <CardDescription>Choose a new password for your Civcon Office account.</CardDescription>
        </CardHeader>
        <CardContent>
          {!token ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Invalid link</AlertTitle>
              <AlertDescription>This reset link is missing its token. Please request a new one from the login page.</AlertDescription>
            </Alert>
          ) : status === "success" ? (
            <Alert className="bg-green-50 border-green-500">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              <AlertTitle className="text-green-700">Password updated</AlertTitle>
              <AlertDescription className="text-green-700">
                Your password has been changed. Redirecting you to the login page…
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {status === "error" && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Error</AlertTitle>
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="newPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>New Password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="••••••••" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="confirmPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirm Password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="••••••••" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full" disabled={status === "pending"}>
                    {status === "pending" ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Updating…
                      </>
                    ) : (
                      "Update password"
                    )}
                  </Button>
                </form>
              </Form>
            </>
          )}
        </CardContent>
        <CardFooter className="justify-center text-sm">
          <button className="text-primary hover:underline" onClick={() => setLocation("/login")} type="button">
            Back to login
          </button>
        </CardFooter>
      </Card>
    </div>
  );
}
