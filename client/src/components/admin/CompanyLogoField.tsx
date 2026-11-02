import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ImageUp, Loader2, Trash2 } from "lucide-react";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

// The PDF logo area is 53 x 22 mm; the preview uses the same shape.
const PDF_LOGO_ASPECT = "53 / 22";
// Plenty for print at that size (about 575 dpi across), and keeps PDFs small.
const MAX_SIDE = 1200;
const MAX_BYTES = 2 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file couldn't be read as an image"));
    };
    img.src = url;
  });
}

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("Couldn't process the image"))), "image/png"),
  );
}

/**
 * Trims transparent or white margins (so the logo fills its space on the PDF) and scales it
 * down to at most MAX_SIDE pixels. Never scales up.
 */
async function prepareLogo(file: File): Promise<Blob> {
  const img = await loadImage(file);
  const source = document.createElement("canvas");
  source.width = img.naturalWidth;
  source.height = img.naturalHeight;
  const ctx = source.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, source.width, source.height);

  let top = height, left = width, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const blank = data[i + 3] < 16 || (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245);
      if (blank) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) throw new Error("The image looks empty (it's all white or transparent)");

  const cropW = right - left + 1;
  const cropH = bottom - top + 1;
  let scale = Math.min(1, MAX_SIDE / Math.max(cropW, cropH));
  for (;;) {
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(cropW * scale));
    out.height = Math.max(1, Math.round(cropH * scale));
    const outCtx = out.getContext("2d")!;
    outCtx.imageSmoothingQuality = "high";
    outCtx.drawImage(source, left, top, cropW, cropH, 0, 0, out.width, out.height);
    const blob = await toPngBlob(out);
    if (blob.size <= MAX_BYTES || scale < 0.1) return blob;
    scale *= 0.75; // still too big (very detailed image): shrink and retry
  }
}

/** Upload, preview and remove a company's PDF logo. */
export function CompanyLogoField({ companyId }: { companyId: number }) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(() => Date.now());
  const [hasLogo, setHasLogo] = useState(true);

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (file.type !== "image/png") throw new Error("Please choose a PNG file");
      const blob = await prepareLogo(file);
      const res = await fetch(`/api/admin/companies/${companyId}/logo`, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: blob,
        credentials: "include",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? `Upload failed (${res.status})`);
      }
    },
    onSuccess: () => {
      setHasLogo(true);
      setVersion(Date.now());
      toast({ title: "Logo saved", description: "New PDFs for this company will use it." });
    },
    onError: (err: Error) => toast({ title: "Couldn't upload the logo", description: err.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async () => apiRequest("DELETE", `/api/admin/companies/${companyId}/logo`),
    onSuccess: () => {
      setVersion(Date.now());
      toast({ title: "Logo removed" });
    },
    onError: (err: Error) => toast({ title: "Couldn't remove the logo", description: formatApiError(err), variant: "destructive" }),
  });

  const busy = upload.isPending || remove.isPending;

  return (
    <div className="space-y-1.5">
      <Label>PDF logo</Label>
      <div
        className="flex w-full max-w-[265px] items-center justify-center rounded-md border border-dashed bg-white p-1"
        style={{ aspectRatio: PDF_LOGO_ASPECT }}
      >
        {hasLogo ? (
          <img
            key={version}
            src={`/api/admin/companies/${companyId}/logo?v=${version}`}
            alt="Company logo"
            className="max-h-full max-w-full object-contain"
            onLoad={() => setHasLogo(true)}
            onError={() => setHasLogo(false)}
          />
        ) : (
          <span className="px-2 text-center text-xs text-muted-foreground">No logo: the company name is printed instead</span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        PNG, shown here at the shape it takes on the PDF. Blank edges are trimmed and it's scaled to fit automatically.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload.mutate(file);
          }}
        />
        <Button type="button" variant="outline" size="sm" className="min-h-[44px]" disabled={busy} onClick={() => inputRef.current?.click()}>
          {upload.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageUp className="mr-2 h-4 w-4" />}
          {hasLogo ? "Replace logo" : "Upload logo"}
        </Button>
        {hasLogo && (
          <Button type="button" variant="ghost" size="sm" className="min-h-[44px]" disabled={busy} onClick={() => remove.mutate()}>
            <Trash2 className="mr-2 h-4 w-4" />
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
