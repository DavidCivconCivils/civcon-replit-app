import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Bug, Loader2 } from "lucide-react";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const CATEGORIES = [
  { value: "bug", label: "Something isn't working" },
  { value: "data", label: "Wrong or missing data" },
  { value: "access", label: "Can't access something" },
  { value: "suggestion", label: "Suggestion" },
  { value: "other", label: "Other" },
];

/** Header button that opens a form emailing a problem report to the developers. */
export function ReportIssueButton() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("bug");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");

  const reset = () => {
    setCategory("bug");
    setSummary("");
    setDescription("");
  };

  const report = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/issues/report", {
        category,
        summary,
        description,
        pageUrl: window.location.href,
      });
      return res.json() as Promise<{ message: string }>;
    },
    onSuccess: (data) => {
      toast({ title: "Report sent", description: data.message });
      reset();
      setOpen(false);
    },
    onError: (error) => {
      toast({ title: "Couldn't send report", description: formatApiError(error, "Please try again."), variant: "destructive" });
    },
  });

  const canSend = summary.trim().length >= 3 && description.trim().length >= 5 && !report.isPending;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="min-h-[36px] gap-1.5 px-2.5 border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
        onClick={() => setOpen(true)}
        aria-label="Report an issue"
        title="Report an issue"
        data-testid="button-report-issue"
      >
        <Bug className="h-4 w-4" />
        <span className="hidden sm:inline text-sm font-semibold">Report issue</span>
      </Button>

      <Dialog open={open} onOpenChange={(next) => !report.isPending && setOpen(next)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Report an issue</DialogTitle>
            <DialogDescription>
              This emails the developers. The page you're on and your name are included automatically.
            </DialogDescription>
          </DialogHeader>

          <form
            id="report-issue-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (canSend) report.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="issue-category">Type</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="issue-category" data-testid="select-issue-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="issue-summary">Summary</Label>
              <Input
                id="issue-summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                maxLength={200}
                placeholder="e.g. Approve button missing on requisition REQ-2026-0123"
                data-testid="input-issue-summary"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="issue-description">What happened?</Label>
              <Textarea
                id="issue-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={5000}
                rows={6}
                placeholder="What were you trying to do, what did you expect, and what happened instead?"
                data-testid="input-issue-description"
              />
            </div>
          </form>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={report.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="report-issue-form" disabled={!canSend} data-testid="button-send-issue">
              {report.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
