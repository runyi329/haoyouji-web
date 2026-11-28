import { useRef, type ReactNode, type RefObject } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogDescription, DialogOverlay, DialogPortal, DialogTitle, useDialogComposition } from "./ui/dialog";
import { X } from "lucide-react";
import "./miban-architecture-d37-accessibility.css";

export function D37LiveStatus({ children, className = "sr-only" }: { children: ReactNode; className?: string }) {
  return <p role="status" aria-live="polite" aria-atomic="true" className={className}>{children}</p>;
}

export interface D37DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
  busy?: boolean;
  showCloseButton?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

function D37DialogContent({ title, description, children, className = "", busy = false, showCloseButton = true, onClose, returnFocusRef }: D37DialogProps) {
  const returnFocus = useRef<HTMLElement | null>(null);
  const { isComposing } = useDialogComposition();
  return <DialogPortal>
    <DialogOverlay className="z-[10000]" />
    <DialogPrimitive.Content
      className={`miban-architecture-d37 fixed left-1/2 top-1/2 z-[10001] max-h-[90dvh] w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-5 text-gray-800 shadow-2xl ${className}`}
      aria-busy={busy}
      onOpenAutoFocus={() => { returnFocus.current = returnFocusRef?.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null); }}
      onCloseAutoFocus={event => {
        // Controlled legacy entry points have no DialogTrigger. Restore the actual opener.
        const opener = returnFocus.current;
        if (opener?.isConnected) { event.preventDefault(); opener.focus(); }
      }}
      onEscapeKeyDown={event => { if (busy || event.isComposing || isComposing()) event.preventDefault(); }}
      onPointerDownOutside={event => { if (busy) event.preventDefault(); }}
      onInteractOutside={event => { if (busy) event.preventDefault(); }}
    >
      <DialogTitle className="sr-only">{title}</DialogTitle>
      <DialogDescription className="sr-only">{description}</DialogDescription>
      {showCloseButton && <button type="button" aria-label={`关闭${title}`} disabled={busy} onClick={onClose} className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-600 disabled:opacity-50"><X className="h-4 w-4" aria-hidden="true" /></button>}
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>;
}

/** Uses the application's Radix modal for focus trapping, Escape, background hiding and scroll lock. */
export function D37Dialog(props: D37DialogProps) {
  return <Dialog open={props.open} onOpenChange={open => { if (!open && !props.busy) props.onClose(); }}>
    <D37DialogContent {...props} />
  </Dialog>;
}
