import Link from "next/link";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";

export default async function AuthPage({ searchParams }: { searchParams: Promise<{ next?: string; returnTo?: string; error?: string }> }) {
  const params = await searchParams;
  const next = customerReturnPath(params.next ?? params.returnTo);
  return <main className="mx-auto max-w-xl px-5 py-12 text-white">
    <h1 className="text-3xl font-semibold">Sign in to NORO</h1>
    <a className="noro-btn noro-btn-secondary mt-6 w-full" href={`/auth/google?next=${encodeURIComponent(next)}`}>Continue with Google</a>
    {params.error ? <p className="mt-4 text-sm text-rose-300">Google sign-in could not be completed. Try again or use email and password.</p> : null}
    <p className="mt-5 text-sm">Or <Link className="underline" href={`/data?returnTo=${encodeURIComponent(next)}`}>continue with email and password</Link>.</p>
  </main>;
}
