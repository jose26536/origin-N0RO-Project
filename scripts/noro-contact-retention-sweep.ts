/** One contact-retention sweep over every account outreach file under NORO_DATA_ROOT (for cron). Prints counts only. */
import { sweepContactRetention } from '../src/lib/noro-data/outreach/retention-sweep';
sweepContactRetention().then(r => { console.log(JSON.stringify(r, null, 2)); if (r.failures.length) process.exitCode = 2; }).catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
