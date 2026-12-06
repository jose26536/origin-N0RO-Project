'use client';
import { useSearchParams } from 'next/navigation';
import { billingRecoveryCopy } from '@/lib/noro-data/billing-recovery-copy';
import { isLaunchProduct } from '@/lib/noro-data/launch-catalog';
export function TrialRecoveryNotice() {
 const params = useSearchParams(), chosen = params?.get('product') ?? null;
 const product = chosen && isLaunchProduct(chosen) ? chosen : null, canceled = params?.get('billing') === 'cancel';
 if (!product) return null;
 return <aside className="n-notice n-notice--brand block" aria-label="Selected product activation"><p className="font-semibold">Selected product: {product}</p>{canceled && <p role="status" className="mt-2 text-sm">{billingRecoveryCopy('cancel')}</p>}<a href={`#${product}`} className="n-link mt-2 inline-block">{canceled ? 'Resume card setup' : 'Continue selected product activation'} →</a><p className="mt-2 text-xs text-[var(--fg-3)]">Card acceptance depends on the payment network and issuer. If Stripe reports transaction_not_allowed, ask your bank about recurring subscription setup or use another eligible card. No trial is activated by returning to this page.</p></aside>;
}
