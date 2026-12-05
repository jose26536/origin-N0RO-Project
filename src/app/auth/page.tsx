import Link from "next/link";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";
import { N0roMark } from "@/components/n0ro/brand";

export const metadata = { title: "Sign in | N0RO" };

export default async function AuthPage({ searchParams }: { searchParams: Promise<{ next?: string; returnTo?: string; error?: string }> }) {
  const params = await searchParams;
  const next = customerReturnPath(params.next ?? params.returnTo);
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-[var(--ink-1)] px-6 py-16">
      <div className="n-grid-bg pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_50%_50%_at_50%_40%,#000,transparent)]" aria-hidden />
      <div className="relative w-full max-w-sm">
        <Link href="/" aria-label="N0RO home" className="mx-auto block h-16 w-16"><N0roMark size={64} /></Link>
        <div className="n-card n-card--raised mt-6 p-7">
          <h1 className="text-center text-[22px] font-semibold tracking-[-0.02em]">Sign in to N0RO</h1>
          <p className="mt-1.5 text-center text-[13px] text-[var(--fg-3)]">One account across Leads, E-commerce, Verify and Intelligence.</p>
          <a className="n-btn n-btn--light mt-6 w-full" href={`/auth/google?next=${encodeURIComponent(next)}`}>Continue with Google</a>
          {params.error ? <p role="alert" className="n-notice n-notice--error mt-4 text-[12.5px]">Google sign-in could not be completed. Try again or use email and password.</p> : null}
          <div className="my-5 flex items-center gap-3 text-[11.5px] text-[var(--fg-4)]"><span className="h-px flex-1 bg-[var(--line-1)]" />or<span className="h-px flex-1 bg-[var(--line-1)]" /></div>
          <Link className="n-btn n-btn--secondary w-full" href={`/data?returnTo=${encodeURIComponent(next)}`}>Continue with email and password</Link>
        </div>
      </div>
    </main>
  );
}
