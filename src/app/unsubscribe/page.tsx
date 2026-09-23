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

  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        background: "#f7f7f5",
        color: "#1a1a1a",
      }}
    >
      <div style={{ maxWidth: "28rem", width: "100%" }}>
        <p
          style={{
            margin: "0 0 0.5rem",
            fontSize: "0.85rem",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: "#666",
          }}
        >
          NORO
        </p>
        <h1 style={{ margin: "0 0 0.75rem", fontSize: "1.5rem", fontWeight: 600 }}>{copy.title}</h1>
        <p style={{ margin: 0, lineHeight: 1.5, color: "#333" }}>{copy.body}</p>
      </div>
    </main>
  );
}
