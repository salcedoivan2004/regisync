"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Renders floating chrome (presentation bar, student preview dock) at the
 * document body so it stacks above dialogs and stays interactive while a
 * modal slide-over is open.
 */
export function FloatingPortal({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el ? createPortal(<div style={{ pointerEvents: "auto" }}>{children}</div>, el) : null;
}
