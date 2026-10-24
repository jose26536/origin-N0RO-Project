import {CommerceSignalIntelligence} from '@/components/noro-data/CommerceSignalIntelligence';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <CommerceSignalIntelligence signalId={id}/>;}
