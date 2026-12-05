import { resolveUnsubscribeRequest } from "@/lib/noro-data/unsubscribe";

export const dynamic = "force-dynamic";

function messageFor(state: Awaited<ReturnType<typeof resolveUnsubscribeRequest>>): {
  title: string;
  body: string;
} {
  if (state.status === "ok") {
    return {
      title: state.already ? "Already unsubscribed" : "You are unsubscribed",
      body: "You will not receive further outreach emails from this sender for this account.",
    };
  }
  if (state.status === "idle") {
    return {
      title: "Unsubscribe",
      body: "Use the unsubscribe link from your email. This page does not accept an email address in the URL.",
    };
  }
  switch (state.code) {
    case "PLAIN_EMAIL_DENIED":
      return {
        title: "Invalid request",
        body: "Unsubscribe links must use a signed token. Email addresses in the URL are not accepted.",
      };
    case "TOKEN_EXPIRED":
      return {
        title: "Link expired",
        body: "This unsubscribe link has expired. Contact the sender if you still receive unwanted mail.",
      };
    default:
      return {
        title: "Link not valid",
        body: "This unsubscribe link is invalid or no longer recognized. No change was made.",
      };
  }
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const query = await searchParams;
  const state = await resolveUnsubscribeRequest(query);
  const copy = messageFor(state);

  const ok = state.status === "ok";
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--ink-1)] px-6 py-16">
      <div className="n-card n-card--raised w-full max-w-md p-7">
        <p className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--fg-2)]">N0RO</p>
        <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.02em]">{copy.title}</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[var(--fg-2)]">{copy.body}</p>
        {state.status !== "idle" ? (
          <p className={`n-status mt-5 ${ok ? "n-status--official" : "n-status--missing"}`}>{ok ? "Preference saved" : "No change made"}</p>
        ) : null}
      </div>
    </main>
  );
}
