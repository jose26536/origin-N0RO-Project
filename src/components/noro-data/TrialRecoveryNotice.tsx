'use client';
import { useEffect, useState } from 'react';
import { billingRecoveryCopy } from '@/lib/noro-data/billing-recovery-copy';
import { isLaunchProduct } from '@/lib/noro-data/launch-catalog';
export function TrialRecoveryNotice() {
 const [product, setProduct] = useState<string | null>(null), [canceled, setCanceled] = useState(false);
 useEffect(() => { const p = new URLSearchParams(window.location.search), chosen = p.get('product'); setProduct(chosen && isLaunchProduct(chosen) ? chosen : null); setCanceled(p.get('billing') === 'cancel'); }, []);
 if (!product) return null;
 return <aside className="mb-6 rounded-xl border border-violet-400/30 p-4" aria-label="Selected product activation"><p className="font-semibold">Selected product: {product}</p>{canceled && <p role="status" className="mt-2 text-sm">{billingRecoveryCopy('cancel')}</p>}<a href={`#${product}`} className="mt-2 inline-block text-violet-300">{canceled ? 'Resume card setup' : 'Continue selected product activation'} →</a><p className="mt-2 text-xs text-[var(--fg-3)]">Card acceptance depends on the payment network and issuer. If Stripe reports transaction_not_allowed, ask your bank about recurring subscription setup or use another eligible card. No trial is activated by returning to this page.</p></aside>;
}
