import { Toggle } from "civcon-ui";
import { AlertTriangle, Archive, Bell, Paperclip, Star } from "lucide-react";

export function Basic() {
  return (
    <Toggle variant="outline" pressed aria-label="Show overdue requisitions only">
      <AlertTriangle />
      Overdue only
    </Toggle>
  );
}

export function Variants() {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          default — unpressed is bare text, pressed fills with accent
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Toggle aria-label="Include archived projects">
            <Archive />
            Include archived
          </Toggle>
          <Toggle pressed aria-label="Only orders with attachments">
            <Paperclip />
            Has attachments
          </Toggle>
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          outline — bordered in both states
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Toggle variant="outline" aria-label="Include archived projects">
            <Archive />
            Include archived
          </Toggle>
          <Toggle variant="outline" pressed aria-label="Only orders with attachments">
            <Paperclip />
            Has attachments
          </Toggle>
        </div>
      </div>
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Toggle variant="outline" size="sm" aria-label="Watch this project">
        <Star />
        Watching
      </Toggle>
      <Toggle variant="outline" size="default" aria-label="Watch this project">
        <Star />
        Watching
      </Toggle>
      <Toggle variant="outline" size="lg" aria-label="Watch this project">
        <Star />
        Watching
      </Toggle>
    </div>
  );
}

export function States() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Toggle variant="outline" aria-label="Email me on approval">
        <Bell />
        Notify on approval
      </Toggle>
      <Toggle variant="outline" pressed aria-label="Email me on approval">
        <Bell />
        Notify on approval
      </Toggle>
      <Toggle variant="outline" disabled aria-label="Email me on approval">
        <Bell />
        Notify on approval
      </Toggle>
      <Toggle variant="outline" pressed disabled aria-label="Email me on approval">
        <Bell />
        Notify on approval
      </Toggle>
    </div>
  );
}

export function IconOnly() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Toggle variant="outline" size="sm" aria-label="Flag requisition">
        <AlertTriangle />
      </Toggle>
      <Toggle variant="outline" size="sm" pressed aria-label="Star supplier">
        <Star />
      </Toggle>
      <Toggle variant="outline" size="sm" aria-label="Mute notifications">
        <Bell />
      </Toggle>
    </div>
  );
}
