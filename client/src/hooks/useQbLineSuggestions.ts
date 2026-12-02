// Fills a line's blank Product/Service, Class and VAT from what was used before, and keeps
// track of which fields are still "Suggested" so the screen can tag them. Saving accepts them.
import { useCallback, useEffect, useRef, useState } from "react";
import { qbApi } from "@/lib/quickbooksApi";
import { applySuggestion, withoutSuggestedMarks, type LineCoding, type LineSuggestionResult, type SuggestedFields } from "@/lib/qbLineCoding";

export interface SuggestableLine {
  key: string;
  description: string;
  coding: LineCoding;
}

interface Options {
  enabled: boolean;
  supplierId: number | null | undefined;
  projectId: number | null | undefined;
  /** The lines as they are right now (read again when an answer arrives) */
  getLines: () => SuggestableLine[];
  patchLine: (key: string, patch: LineCoding) => void;
  /** Changes when lines are added or removed, so the first fill waits for the lines to exist */
  lineCount: number;
}

const needsSuggestion = (l: SuggestableLine) =>
  !!l.description.trim() && !((l.coding.qbItemId || l.coding.qbAccountId) && l.coding.qbClassId && l.coding.qbTaxCodeId);

export function useQbLineSuggestions({ enabled, supplierId, projectId, getLines, patchLine, lineCount }: Options) {
  const [marks, setMarks] = useState<Record<string, SuggestedFields>>({});
  const started = useRef(false);
  const latest = useRef({ getLines, patchLine });
  latest.current = { getLines, patchLine };

  const suggest = useCallback(async (keys?: string[]) => {
    const wanted = latest.current.getLines().filter((l) => (!keys || keys.includes(l.key)) && needsSuggestion(l));
    if (wanted.length === 0) return;
    try {
      const results = await qbApi<(LineSuggestionResult & { key: string })[]>("POST", "/api/quickbooks/suggestions/lines", {
        supplierId: supplierId ?? null,
        projectId: projectId ?? null,
        lines: wanted.map((l) => ({ key: l.key, description: l.description })),
      });
      // Re-read the lines: the user may have filled a field while the answer was on its way
      const current = new Map(latest.current.getLines().map((l) => [l.key, l]));
      const added: Record<string, SuggestedFields> = {};
      for (const r of results) {
        const line = current.get(r.key);
        if (!line) continue;
        const { patch, fields } = applySuggestion(line.coding, r);
        if (Object.keys(patch).length === 0) continue;
        latest.current.patchLine(r.key, patch);
        added[r.key] = { ...fields };
      }
      if (Object.keys(added).length) setMarks((prev) => ({ ...prev, ...added }));
    } catch {
      // Suggestions are a convenience; the pickers still work without them.
    }
  }, [supplierId, projectId]);

  // First fill, once per edit session, when the lines and QuickBooks lists are ready
  useEffect(() => {
    if (!enabled) { started.current = false; setMarks({}); return; }
    if (started.current || lineCount === 0) return;
    started.current = true;
    void suggest();
  }, [enabled, lineCount, suggest]);

  /** Call from the coding fields' onChange: a field someone edits is no longer "Suggested". */
  const noteEdit = useCallback((key: string, edit: LineCoding) => {
    setMarks((prev) => (prev[key] ? { ...prev, [key]: withoutSuggestedMarks(prev[key], edit)! } : prev));
  }, []);

  return { marks, suggest, noteEdit };
}
