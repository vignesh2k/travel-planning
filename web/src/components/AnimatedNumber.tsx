"use client";

import { animate, useMotionValue, useReducedMotion, useTransform, motion } from "motion/react";
import { useEffect } from "react";

/** Counts smoothly to `value` whenever it changes. */
export function AnimatedNumber({ value }: { value: number }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => Math.round(v).toString());
  const reduce = useReducedMotion();
  useEffect(() => {
    const c = animate(mv, value, reduce ? { duration: 0 } : { duration: 0.6, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [mv, value, reduce]);
  return <motion.span>{text}</motion.span>;
}
