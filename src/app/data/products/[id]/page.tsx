import { StoreIntelligence } from '@/components/noro-data/StoreIntelligence';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <StoreIntelligence resource="products" id={id} />; }
