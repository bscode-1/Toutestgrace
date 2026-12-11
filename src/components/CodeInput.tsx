"use client";

import { useEffect, useRef } from "react";

export default function CodeInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  autoFocus = false,
  app = false,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  app?: boolean; // true inside the app (dark-mode aware); false on the login page
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const box = app
    ? "w-full min-w-0 h-12 rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-700 text-center text-xl font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
    : "w-full min-w-0 h-12 rounded-xl border border-slate-200 text-center text-xl font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50";

  function focusAt(i: number) {
    const el = refs.current[Math.max(0, Math.min(length - 1, i))];
    el?.focus();
    el?.select();
  }

  // focus after React has re-rendered with the new value
  function focusLater(i: number) {
    setTimeout(() => focusAt(i), 0);
  }

  useEffect(() => {
    if (autoFocus) focusAt(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // type one or more digits starting at box i
  function setAt(i: number, raw: string) {
    const d = raw.replace(/\D/g, "");
    if (!d) return;
    const next = value.split("");
    let pos = Math.min(i, value.length); // never leave a gap
    for (const ch of d) {
      if (pos >= length) break;
      next[pos] = ch;
      pos++;
    }
    onChange(next.join("").slice(0, length));
    focusLater(pos);
  }

  function onKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (/^\d$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setAt(i, e.key);
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value[i]) {
        onChange(value.slice(0, i) + value.slice(i + 1));
        focusLater(i);
      } else if (i > 0) {
        onChange(value.slice(0, i - 1) + value.slice(i));
        focusLater(i - 1);
      }
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusAt(i - 1);
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusAt(i + 1);
    }
  }

  function onPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const d = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!d) return;
    onChange(d);
    focusLater(Math.min(d.length, length - 1));
  }

  return (
    <div className="flex gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          className={box}
          // typing is handled in onKeyDown; onChange covers phone autofill and keyboards that skip key events
          onChange={(e) => setAt(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onFocus={(e) => {
            if (i > value.length) focusAt(value.length);
            else e.target.select();
          }}
        />
      ))}
    </div>
  );
}
