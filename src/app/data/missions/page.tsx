import { MissionControl } from '@/components/ai-native/MissionControl';
import { missionMode } from '@/lib/ai-native/runtime';
export const metadata={title:'Mission Control | N0RO'};
export const dynamic='force-dynamic';
export default function Page(){
 if(!missionMode())return <main className="mx-auto w-full max-w-[880px] px-4 py-8 sm:px-8"><p className="n-eyebrow">N0RO Command</p><h1 className="n-page-title mt-2">Mission Control</h1><p className="n-notice mt-6">Mission Control is not enabled in this environment.</p></main>;
 return <MissionControl/>;
}
