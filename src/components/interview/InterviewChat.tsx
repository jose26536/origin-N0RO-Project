"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  completeInterview,
  saveAnswer,
} from "@/lib/actions/project";
import {
  formatAnswerForDisplay,
  INTERVIEW_QUESTIONS,
  TOTAL_QUESTIONS,
} from "@/lib/interview/questions";
import type {
  AccountPayload,
  ChatMessage,
  InterviewQuestion,
} from "@/lib/interview/types";
import { AccountForm } from "./AccountForm";
import { AnswerInput } from "./AnswerInput";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";

type InterviewChatProps = {
  projectId: string;
  initialStep?: number;
  onComplete: () => void;
};

export function InterviewChat({
  projectId,
  initialStep = 0,
  onComplete,
}: InterviewChatProps) {
  const [step, setStep] = useState(
    Math.min(Math.max(initialStep, 0), TOTAL_QUESTIONS - 1),
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [activeQuestion, setActiveQuestion] =
    useState<InterviewQuestion | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping, activeQuestion, scrollToBottom]);

  useEffect(() => {
    let cancelled = false;

    async function presentQuestion() {
      if (step >= TOTAL_QUESTIONS) return;
      const question = INTERVIEW_QUESTIONS[step];

      setActiveQuestion(null);
      setIsTyping(true);
      await wait(900 + Math.random() * 500);
      if (cancelled) return;

      setIsTyping(false);
      setMessages((prev) => {
        if (prev.some((m) => m.role === "ai" && m.questionId === question.id)) {
          return prev;
        }
        return [
          ...prev,
          {
            id: `ai-${question.id}-${Date.now()}`,
            role: "ai",
            content: question.prompt,
            questionId: question.id,
          },
        ];
      });
      if (!cancelled) {
        setActiveQuestion(question);
      }
    }

    void presentQuestion();
    return () => {
      cancelled = true;
    };
  }, [step]);

  async function handleAnswer(value: string | number | boolean | string[]) {
    const question = activeQuestion;
    if (!question || question.type === "account" || isSaving) return;

    setError(null);
    setIsSaving(true);
    setActiveQuestion(null);

    const display = formatAnswerForDisplay(question, value);
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${question.id}-${Date.now()}`,
        role: "user",
        content: display,
      },
    ]);

    try {
      if (question.field === "account") {
        throw new Error("Invalid interview step.");
      }

      await saveAnswer({
        projectId,
        field: question.field,
        value,
        step,
      });
      setStep((s) => s + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
      setActiveQuestion(question);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAccount(payload: AccountPayload) {
    const question = activeQuestion;
    if (!question || isSaving) return;

    setError(null);
    setIsSaving(true);
    setActiveQuestion(null);

    setMessages((prev) => [
      ...prev,
      {
        id: `user-account-${Date.now()}`,
        role: "user",
        content: payload.email,
      },
    ]);

    try {
      await completeInterview({
        projectId,
        email: payload.email,
        authMethod: payload.authMethod,
        password: payload.password,
      });
      onComplete();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create your account.",
      );
      setActiveQuestion(question);
      setIsSaving(false);
    }
  }

  const progress = Math.min(step / TOTAL_QUESTIONS, 1);

  return (
    <div className="relative flex min-h-dvh flex-col">
      <div className="pointer-events-none absolute inset-0 bg-atmosphere-subtle" />
      <div className="pointer-events-none absolute inset-0 bg-grain opacity-[0.03]" />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <p className="font-display text-[17px] tracking-[-0.02em] text-stone-200">
          N0RO
        </p>
        <div className="flex items-center gap-3">
          <span className="text-[12px] tabular-nums text-stone-500">
            {Math.min(step + 1, TOTAL_QUESTIONS)} / {TOTAL_QUESTIONS}
          </span>
          <div className="h-[2px] w-24 overflow-hidden rounded-full bg-stone-800 sm:w-32">
            <motion.div
              className="h-full bg-stone-300"
              initial={false}
              animate={{ width: `${progress * 100}%` }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-4 sm:px-6">
        <div className="flex-1 space-y-6 overflow-y-auto py-4 sm:py-8">
          <AnimatePresence initial={false}>
            {messages.map((message) => {
              const q = INTERVIEW_QUESTIONS.find(
                (item) => item.id === message.questionId,
              );
              return (
                <MessageBubble
                  key={message.id}
                  role={message.role}
                  content={message.content}
                  helper={
                    message.role === "ai" &&
                    activeQuestion?.id === message.questionId
                      ? q?.helper
                      : undefined
                  }
                />
              );
            })}
          </AnimatePresence>

          {isTyping ? <TypingIndicator /> : null}
          <div ref={bottomRef} />
        </div>

        <div className="sticky bottom-0 border-t border-white/[0.04] bg-gradient-to-t from-[#070707] via-[#070707]/95 to-transparent pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {error ? (
            <p className="mb-3 text-[13px] text-red-400/90">{error}</p>
          ) : null}

          {activeQuestion?.type === "account" ? (
            <AccountForm disabled={isSaving} onSubmit={handleAccount} />
          ) : activeQuestion ? (
            <AnswerInput
              question={activeQuestion}
              disabled={isSaving}
              onSubmit={handleAnswer}
            />
          ) : (
            <div className="h-14" />
          )}
        </div>
      </div>
    </div>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
