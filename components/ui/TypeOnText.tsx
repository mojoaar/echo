'use client';

import { useEffect, useRef } from 'react';

const CHAR_INTERVAL_MS = 40;
const CURSOR_HOLD_MS = 3000;

export default function TypeOnText({
  text,
  onComplete,
}: {
  text: string;
  onComplete?: () => void;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const animated = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (animated.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = text;
      onCompleteRef.current?.();
      return;
    }
    animated.current = true;

    el.textContent = '';
    const cursor = document.createElement('span');
    cursor.className = 'type-cursor';
    cursor.style.height = '1em';
    el.appendChild(cursor);

    let i = 0;
    let cursorTimeout: number | null = null;
    let completed = false;
    const finish = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current?.();
    };
    const timer = window.setInterval(() => {
      if (i < text.length) {
        el.insertBefore(document.createTextNode(text[i]), cursor);
        i += 1;
        return;
      }
      window.clearInterval(timer);
      finish();
      cursorTimeout = window.setTimeout(() => cursor.remove(), CURSOR_HOLD_MS);
    }, CHAR_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      if (cursorTimeout !== null) window.clearTimeout(cursorTimeout);
    };
  }, [text]);

  return (
    <h1 className="ip-hero" ref={ref} aria-label={text}>
      {text}
    </h1>
  );
}
