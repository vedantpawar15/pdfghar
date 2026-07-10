import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type ConversionLoadingOverlayProps = {
  open: boolean;
  statusText: string;
};

/**
 * Full-screen loading UI: status line + horizontal progress bar with percentage.
 * Progress is simulated (eases toward ~92% until the job finishes).
 */
export function ConversionLoadingOverlay({ open, statusText }: ConversionLoadingOverlayProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!open) {
      setProgress(0);
      return;
    }
    setProgress(0);
    const start = Date.now();
    const id = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const cap = 92;
      const p = Math.min(cap, 100 * (1 - Math.exp(-elapsed / 6500)));
      setProgress(p);
    }, 80);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const pct = Math.round(progress);

  const content = (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[hsl(220_14%_97%)]/95 dark:bg-background/95 backdrop-blur-[2px] px-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={`${statusText} ${pct}%`}
    >
      <p className="text-center text-lg sm:text-xl font-medium text-foreground/85 tracking-tight max-w-md">
        {statusText}
      </p>

      <div className="mt-10 w-full max-w-sm">
        <p className="text-center text-2xl font-semibold tabular-nums text-foreground mb-3">{pct}%</p>
        <div className="h-2.5 rounded-full bg-muted overflow-hidden border border-border/60">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-150 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
