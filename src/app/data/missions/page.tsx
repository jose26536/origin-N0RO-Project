import { MissionControl } from '@/components/ai-native/MissionControl';
import { missionMode } from '@/lib/ai-native/runtime';
export const metadata={title:'Mission Control | N0RO'};
export const dynamic='force-dynamic';
export default function Page(){
 if(!missionMode())return <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8"><p className="n-eyebrow">Leads · Missions</p><h1 className="n-page-title mt-2">Mission Control</h1><p className="n-notice mt-6 max-w-2xl">Mission Control is not enabled in this environment. Nothing runs and nothing is saved here until it is switched on.</p></main>;
 return <MissionControl/>;
}
