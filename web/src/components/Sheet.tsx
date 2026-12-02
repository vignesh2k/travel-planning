"use client";

import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

const SNAPS = [0.18, 0.55, 0.92]; // fraction of viewport height the sheet covers

/** Mobile bottom sheet with drag-to-snap. Reports its visible height so the map can pad around it. */
export function Sheet({
  children,
  header,
  onHeightChange,
}: {
  children: ReactNode;
  header: ReactNode;
  onHeightChange: (px: number) => void;
}) {
  const reduce = useReducedMotion();
  const [vh, setVh] = useState(800);
  const [snap, setSnap] = useState(1);
  const y = useMotionValue(0);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => setVh(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const offsetFor = (i: number) => vh * (1 - SNAPS[i]);

  useEffect(() => {
    const target = offsetFor(snap);
    const controls = animate(y, target, reduce ? { duration: 0 } : { type: "spring", stiffness: 340, damping: 36 });
    onHeightChange(vh - target);
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, vh]);

  return (
    <motion.div
      className="fixed inset-x-0 top-0 z-20 flex h-[100dvh] flex-col rounded-t-[22px] border-t border-ink-900/10 bg-cream-50/95 shadow-[0_-12px_40px_-12px_rgba(31,26,20,0.35)] backdrop-blur-md lg:hidden"
      style={{ y }}
      drag="y"
      dragListener={false}
      dragConstraints={{ top: offsetFor(2), bottom: offsetFor(0) }}
      dragElastic={0.08}
      dragMomentum={false}
    >
      <motion.div
        className="cursor-grab touch-none px-5 pb-2 pt-2.5 active:cursor-grabbing"
        onPan={(_, info) => y.set(Math.min(offsetFor(0), Math.max(offsetFor(2), y.get() + info.delta.y)))}
        onPanEnd={(_, info) => {
          const projected = y.get() + info.velocity.y * 0.2;
          let best = 0;
          SNAPS.forEach((_, i) => {
            if (Math.abs(offsetFor(i) - projected) < Math.abs(offsetFor(best) - projected)) best = i;
          });
          if (best === snap) animate(y, offsetFor(best), { type: "spring", stiffness: 340, damping: 36 });
          setSnap(best);
        }}
        onTap={() => setSnap((s) => (s === 0 ? 1 : s))}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-ink-900/15" />
        {header}
      </motion.div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4" style={{ paddingBottom: vh * (1 - SNAPS[snap]) + 24 }}>
        {children}
      </div>
    </motion.div>
  );
}
