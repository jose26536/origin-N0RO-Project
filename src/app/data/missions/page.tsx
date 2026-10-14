import { MissionControl } from '@/components/ai-native/MissionControl';
export const metadata={title:'Mission Control | N0RO'};
export default function Page(){
 if(process.env.NORO_AI_NATIVE_LOCAL!=='1')return <main className="p-8"><h1>N0RO Mission Control</h1><p>This local milestone is disabled in deployed environments.</p></main>;
 return <MissionControl/>;
}
