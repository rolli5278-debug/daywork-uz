import { Toaster as Sonner } from "sonner";
import { isMobileUI } from "@/mobile/env";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  if (isMobileUI()) {
    // Material "snackbar": dark rounded bar above the bottom navigation, message on the left, text action on the right.
    const offset = { bottom: "calc(var(--nav-h) + var(--sab) + 12px)", left: 12, right: 12 };
    return (
      <Sonner
        position="bottom-center"
        offset={offset}
        mobileOffset={offset}
        duration={4500}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: "flex w-full items-center gap-3 rounded-xl bg-[#26312c] px-4 py-3 text-sm text-white shadow-xl shadow-black/30",
            title: "flex-1 leading-snug",
            description: "text-xs text-white/70",
            actionButton: "ml-auto shrink-0 rounded-md px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-[#f5c542] active:bg-white/10",
            cancelButton: "ml-auto shrink-0 rounded-md px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-white/70",
            error: "!bg-[#5a2420]",
            icon: "shrink-0",
          },
        }}
        {...props}
      />
    );
  }
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
