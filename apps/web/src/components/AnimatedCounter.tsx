'use client';

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface AnimatedCounterProps {
  value: number | null | undefined;
  decimals?: number;
  suffix?: string;
  className?: string;
}

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = '',
  className = '',
}: AnimatedCounterProps) {
  const numRef = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState<string>('—');

  useEffect(() => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      setDisplay('—');
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(`${value.toFixed(decimals)}${suffix}`);
      return;
    }

    const obj = { current: 0 };
    const anim = gsap.to(obj, {
      current: value,
      duration: 1.15,
      ease: 'power3.out',
      scrollTrigger: numRef.current
        ? {
            trigger: numRef.current,
            start: 'top 95%',
            once: true,
          }
        : undefined,
      onUpdate: () => {
        setDisplay(`${obj.current.toFixed(decimals)}${suffix}`);
      },
    });

    return () => {
      anim.kill();
    };
  }, [value, decimals, suffix]);

  return (
    <span ref={numRef} className={className}>
      {display}
    </span>
  );
}
