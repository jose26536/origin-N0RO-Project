"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { AccountPayload } from "@/lib/interview/types";

type AccountFormProps = {
  disabled?: boolean;
  onSubmit: (payload: AccountPayload) => void;
};

export function AccountForm({ disabled, onSubmit }: AccountFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMethod, setAuthMethod] = useState<"password" | "magic_link">(
    "password",
  );
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }

    if (authMethod === "password") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      onSubmit({ email: trimmed, authMethod: "password", password });
      return;
    }

    onSubmit({ email: trimmed, authMethod: "magic_link" });
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      className="space-y-4"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex gap-2">
        {(
          [
            ["password", "Password"],
            ["magic_link", "Magic Link"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            disabled={disabled}
            onClick={() => setAuthMethod(value)}
            className={`rounded-full px-4 py-2 text-[13px] transition ${
              authMethod === value
                ? "bg-stone-100 text-stone-950"
                : "bg-stone-900/80 text-stone-400 ring-1 ring-white/10 hover:text-stone-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <input
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@company.com"
        disabled={disabled}
        className="w-full rounded-2xl border border-white/10 bg-stone-950/70 px-4 py-3.5 text-[15px] text-stone-100 outline-none placeholder:text-stone-600 focus:border-stone-500"
      />

      {authMethod === "password" ? (
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Create a password"
          disabled={disabled}
          className="w-full rounded-2xl border border-white/10 bg-stone-950/70 px-4 py-3.5 text-[15px] text-stone-100 outline-none placeholder:text-stone-600 focus:border-stone-500"
        />
      ) : (
        <p className="text-[13px] leading-relaxed text-stone-500">
          We&apos;ll email you a secure link — no password needed.
        </p>
      )}

      {error ? (
        <p className="text-[13px] text-red-400/90">{error}</p>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={disabled}
          className="rounded-full bg-stone-100 px-6 py-2.5 text-[14px] font-medium text-stone-950 transition enabled:hover:bg-white disabled:opacity-40"
        >
          Create account
        </button>
      </div>
    </motion.form>
  );
}
