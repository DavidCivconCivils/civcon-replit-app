import { ReactNode, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";

interface ProjectSidePanelProps {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** Collapsible frosted-glass panel used in the project page side columns. */
export function ProjectSidePanel({ title, meta, defaultOpen = true, children }: ProjectSidePanelProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="glass-panel">
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 p-4 text-left">
        <span className="text-sm font-semibold">{title}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {meta}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="px-4 pb-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}
