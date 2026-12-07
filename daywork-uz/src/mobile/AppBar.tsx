import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Pages can put their own icon buttons into the top app bar: <AppBarActions>…</AppBarActions>. */
export const AppBarSlot = createContext<HTMLElement | null>(null);
export function AppBarActions({ children }: { children: ReactNode }) {
  const el = useContext(AppBarSlot);
  return el ? createPortal(children, el) : null;
}
