import { AspectRatio } from "civcon-ui";
import { Camera, Map, FileText } from "lucide-react";

export function SitePhoto() {
  return (
    <div className="w-72 overflow-hidden rounded-lg border">
      <AspectRatio ratio={16 / 9}>
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
          <Camera className="h-8 w-8" />
          <span className="text-xs">Ravenswood Viaduct — Pier 3</span>
        </div>
      </AspectRatio>
    </div>
  );
}

export function Ratios() {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="w-56 overflow-hidden rounded-lg border">
        <AspectRatio ratio={16 / 9}>
          <div className="flex h-full w-full items-center justify-center bg-muted text-xs text-muted-foreground">
            16 / 9 — site photo
          </div>
        </AspectRatio>
      </div>
      <div className="w-56 overflow-hidden rounded-lg border">
        <AspectRatio ratio={4 / 3}>
          <div className="flex h-full w-full items-center justify-center bg-muted text-xs text-muted-foreground">
            4 / 3 — delivery note scan
          </div>
        </AspectRatio>
      </div>
      <div className="w-40 overflow-hidden rounded-lg border">
        <AspectRatio ratio={1}>
          <div className="flex h-full w-full items-center justify-center bg-muted text-xs text-muted-foreground">
            1 / 1 — supplier logo
          </div>
        </AspectRatio>
      </div>
    </div>
  );
}

export function DepotMapTile() {
  return (
    <div className="w-72 overflow-hidden rounded-lg border">
      <AspectRatio ratio={3 / 2}>
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-primary text-primary-foreground">
          <Map className="h-8 w-8" />
          <span className="text-sm font-medium">Leeds North Depot</span>
          <span className="text-xs">Kirkstall Road, LS4 2AZ</span>
        </div>
      </AspectRatio>
    </div>
  );
}

export function DocumentThumbnails() {
  return (
    <div className="grid w-72 grid-cols-2 gap-4">
      <div className="overflow-hidden rounded-lg border">
        <AspectRatio ratio={1 / 1.414}>
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
            <FileText className="h-6 w-6" />
            <span className="text-xs">PO-2041.pdf</span>
          </div>
        </AspectRatio>
      </div>
      <div className="overflow-hidden rounded-lg border">
        <AspectRatio ratio={1 / 1.414}>
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
            <FileText className="h-6 w-6" />
            <span className="text-xs">Insurance.pdf</span>
          </div>
        </AspectRatio>
      </div>
    </div>
  );
}
