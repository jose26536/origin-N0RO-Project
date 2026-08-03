"use client";

import { motion } from "framer-motion";

type MessageBubbleProps = {
  role: "ai" | "user";
  content: string;
  helper?: string;
};

export function MessageBubble({ role, content, helper }: MessageBubbleProps) {
  if (role === "user") {
    return (
      <motion.div
        className="flex justify-end"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-stone-100 px-4 py-3 text-[15px] leading-relaxed tracking-[-0.01em] text-stone-950 sm:max-w-[70%]">
          {content}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="flex items-start gap-3"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-800/80 ring-1 ring-white/10">
        <span className="h-2 w-2 rounded-full bg-stone-200" />
      </div>
      <div className="max-w-[85%] sm:max-w-[75%]">
        <p className="text-[17px] leading-relaxed tracking-[-0.015em] text-stone-100 sm:text-[18px]">
          {content}
        </p>
        {helper ? (
          <p className="mt-2 text-[13px] leading-relaxed text-stone-500">
            {helper}
          </p>
        ) : null}
      </div>
    </motion.div>
  );
}
