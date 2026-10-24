import { StoreIntelligence } from '@/components/noro-data/StoreIntelligence';
import { Suspense } from 'react';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <Suspense><StoreIntelligence resource="products" id={id} commerce /></Suspense>; }
