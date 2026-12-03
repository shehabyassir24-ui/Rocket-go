"use client";

import { forwardRef, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icon";
import { Field, type FieldProps } from "./field";

/** 0 = empty, 1 = weak, 2 = fair, 3 = strong. Mirrors the server rules (8+ characters, letters mixed with digits or symbols); the server stays the judge. */
export function passwordScore(value: string): 0 | 1 | 2 | 3 {
  if (!value) return 0;
  const letters = /[A-Za-z؀-ۿ]/.test(value);
  const other = /[0-9\W_]/.test(value);
  if (value.length < 8 || !letters || !other) return 1;
  return value.length >= 12 && /[A-Z]/.test(value) && /[a-z]/.test(value) ? 3 : 2;
}

const LABELS = ["", "ضعيفة", "مقبولة", "قوية"] as const;
const BAR = ["", "bg-danger", "bg-warning", "bg-success"] as const;

export interface PasswordFieldProps extends Omit<FieldProps, "type"> {
  /** Show the strength bar (use when choosing a new password, not when signing in). */
  meter?: boolean;
}

/** Password input with a separate show/hide button under it and an optional strength meter. */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField({ meter, onChange, ...props }, ref) {
  const autoId = useId();
  const inputId = props.id ?? autoId;
  const [visible, setVisible] = useState(false);
  const [score, setScore] = useState<0 | 1 | 2 | 3>(0);
  return (
    <div className="flex flex-col gap-2">
      <Field
        ref={ref}
        {...props}
        id={inputId}
        type={visible ? "text" : "password"}
        dir="ltr"
        className={cn("text-start", props.className)}
        onChange={(e) => {
          if (meter) setScore(passwordScore(e.target.value));
          onChange?.(e);
        }}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        aria-controls={inputId}
        className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted hover:border-accent/60 hover:text-ink"
      >
        <Icon name={visible ? "eyeOff" : "eye"} className="size-4" />
        {visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
      </button>
      {meter && score > 0 ? (
        <div className="flex items-center gap-3" aria-live="polite">
          <div className="flex h-1.5 flex-1 gap-1" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span key={n} className={cn("flex-1 rounded-full", n <= score ? BAR[score] : "bg-line")} />
            ))}
          </div>
          <span className="text-xs font-semibold text-ink-muted">قوة كلمة المرور: {LABELS[score]}</span>
        </div>
      ) : null}
    </div>
  );
});
