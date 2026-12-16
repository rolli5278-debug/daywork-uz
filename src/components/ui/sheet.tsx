import * as D from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isMobileUI } from "@/mobile/env";

type SheetProps = { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode };

/** Material "modal bottom sheet": slides up from the bottom, drag handle on top, rounded corners. */
export function BottomSheet({ open, onOpenChange, title, description, children }: SheetProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <D.Content
          className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-background px-5 pt-2.5 shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-300 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=closed]:duration-200"
          style={{ paddingBottom: "calc(1.25rem + var(--sab))" }}
        >
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
          <D.Title className="text-lg font-bold leading-snug">{title}</D.Title>
          {description ? <D.Description className="mt-0.5 text-sm text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          <div className="mt-4 space-y-4">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Bottom sheet in the mobile interface, centered dialog on the website. */
export function ResponsiveSheet(props: SheetProps) {
  if (isMobileUI()) return <BottomSheet {...props} />;
  const { open, onOpenChange, title, description, children } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
        </DialogContent>
      )}
    </Dialog>
  );
}
