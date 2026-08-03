"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { InterviewQuestion } from "@/lib/interview/types";

type AnswerInputProps = {
  question: InterviewQuestion;
  disabled?: boolean;
  onSubmit: (value: string | number | boolean | string[]) => void;
};

export function AnswerInput(props: AnswerInputProps) {
  return <AnswerInputInner key={props.question.id} {...props} />;
}

function AnswerInputInner({
  question,
  disabled,
  onSubmit,
}: AnswerInputProps) {
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, []);

  const canSubmitText = text.trim().length > 0;
  const canSubmitMulti =
    selected.length > 0 &&
    (!selected.includes("Other") || custom.trim().length > 0);
  const canSubmitSingle =
    selected.length === 1 &&
    (selected[0] !== "Other" || custom.trim().length > 0);

  function submitText() {
    if (!canSubmitText || disabled) return;
    if (question.type === "number") {
      const n = Number(text.replace(/[,$]/g, ""));
      if (Number.isNaN(n) || n < 0) return;
      onSubmit(n);
      return;
    }
    onSubmit(text.trim());
  }

  function toggleOption(option: string) {
    if (disabled) return;

    if (question.type === "boolean") {
      onSubmit(option === "Yes");
      return;
    }

    if (question.type === "single") {
      if (option === "Other" && question.allowCustom) {
        setSelected(["Other"]);
        setShowCustom(true);
        return;
      }
      if (option === "Other") {
        setSelected(["Other"]);
        return;
      }
      onSubmit(option);
      return;
    }

    // multi
    const exclusiveNones = new Set(["No", "No AI", "None"]);
    setSelected((prev) => {
      if (exclusiveNones.has(option)) {
        setShowCustom(false);
        return [option];
      }
      const withoutExclusive = prev.filter((p) => !exclusiveNones.has(p));
      if (withoutExclusive.includes(option)) {
        const next = withoutExclusive.filter((p) => p !== option);
        if (option === "Other") setShowCustom(false);
        return next;
      }
      if (option === "Other" && question.allowCustom) {
        setShowCustom(true);
      }
      return [...withoutExclusive, option];
    });
  }

  function submitSelection() {
    if (disabled) return;
    if (question.type === "multi" && canSubmitMulti) {
      const values = selected.map((s) =>
        s === "Other" ? custom.trim() : s,
      );
      onSubmit(values);
      return;
    }
    if (question.type === "single" && canSubmitSingle) {
      const value =
        selected[0] === "Other" ? custom.trim() : selected[0];
      onSubmit(value);
    }
  }

  if (question.type === "boolean") {
    return (
      <motion.div
        className="flex flex-wrap gap-2"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {["Yes", "No"].map((option) => (
          <OptionChip
            key={option}
            label={option}
            selected={false}
            disabled={disabled}
            onClick={() => toggleOption(option)}
          />
        ))}
      </motion.div>
    );
  }

  if (question.type === "single" || question.type === "multi") {
    return (
      <motion.div
        className="space-y-3"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="flex flex-wrap gap-2">
          {question.options?.map((option) => (
            <OptionChip
              key={option}
              label={option}
              selected={selected.includes(option)}
              disabled={disabled}
              onClick={() => toggleOption(option)}
            />
          ))}
        </div>

        {showCustom ? (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitSelection();
              }
            }}
            placeholder="Tell us who…"
            disabled={disabled}
            className="w-full rounded-2xl border border-white/10 bg-stone-950/60 px-4 py-3 text-[15px] text-stone-100 outline-none placeholder:text-stone-600 focus:border-stone-500"
          />
        ) : null}

        {(question.type === "multi" || showCustom) && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={submitSelection}
              disabled={
                disabled ||
                (question.type === "multi" ? !canSubmitMulti : !canSubmitSingle)
              }
              className="rounded-full bg-stone-100 px-5 py-2.5 text-[14px] font-medium text-stone-950 transition enabled:hover:bg-white disabled:opacity-40"
            >
              Continue
            </button>
          </div>
        )}
      </motion.div>
    );
  }

  if (question.type === "textarea") {
    return (
      <motion.div
        className="relative"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submitText();
            }
          }}
          rows={4}
          placeholder={question.placeholder}
          disabled={disabled}
          className="w-full resize-none rounded-2xl border border-white/10 bg-stone-950/70 px-4 py-3.5 text-[15px] leading-relaxed text-stone-100 outline-none placeholder:text-stone-600 focus:border-stone-500"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-[12px] text-stone-600">⌘ Enter to send</p>
          <button
            type="button"
            onClick={submitText}
            disabled={disabled || !canSubmitText}
            className="rounded-full bg-stone-100 px-5 py-2.5 text-[14px] font-medium text-stone-950 transition enabled:hover:bg-white disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="flex items-end gap-2"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="relative flex-1">
        {question.type === "number" ? (
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-500">
            $
          </span>
        ) : null}
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type={question.type === "number" ? "text" : "text"}
          inputMode={question.type === "number" ? "numeric" : "text"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitText();
            }
          }}
          placeholder={question.placeholder}
          disabled={disabled}
          className={`w-full rounded-2xl border border-white/10 bg-stone-950/70 py-3.5 text-[15px] text-stone-100 outline-none placeholder:text-stone-600 focus:border-stone-500 ${
            question.type === "number" ? "pl-8 pr-4" : "px-4"
          }`}
        />
      </div>
      <button
        type="button"
        onClick={submitText}
        disabled={disabled || !canSubmitText}
        aria-label="Send"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-950 transition enabled:hover:bg-white disabled:opacity-40"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M5 12h14M13 6l6 6-6 6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </motion.div>
  );
}

function OptionChip({
  label,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full px-4 py-2.5 text-[14px] tracking-[-0.01em] transition ${
        selected
          ? "bg-stone-100 text-stone-950"
          : "bg-stone-900/80 text-stone-300 ring-1 ring-white/10 hover:bg-stone-800 hover:text-stone-50"
      } disabled:opacity-50`}
    >
      {label}
    </button>
  );
}
