import { MissionControl } from '@/components/ai-native/MissionControl';
import { missionMode } from '@/lib/ai-native/runtime';
export const metadata={title:'Mission Control | N0RO'};
export const dynamic='force-dynamic';
export default function Page(){
 if(!missionMode())return <main className="p-8"><h1>N0RO Mission Control</h1><p>Mission Control is not enabled in this environment.</p></main>;
 return <MissionControl/>;
}
