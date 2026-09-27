# NORO Verify — tester prospecting report

Generated from lawful public sources only. Contact paths HTTP-verified at build time (User-Agent: NORO-Verify/1.0).

## Summary

| Metric | Value |
|---|---|
| TESTERS_FOUND | 81 |
| TOP_20_READY | 20 |
| CONTACTABLE_NOW | 81 |
| EXPECTED_CHANNEL | contact form: 81 |
| BASE_VERIFIED (prior) | 54 |
| EXPANSION_ADDED | 27 |

## BLOCKERS

- No individual names unless published on company site (most entries remain **company contact**).
- Large enterprises may route contact forms to marketing — lower personal trial rate than segment-3 SMB tools.
- Send/prerequisites: no outbound authorized in this loop; templates are drafts only.
- Honest cap: only 81 orgs met published-contact + HTTP 200 rule (target was 100).

## NEXT_ACTION

1. Manual TOP_20 outreach via published contact forms (see `verify-testers-outreach.md`).
2. Prioritize segment 3 vendors and small VC firms where practitioners can self-try free tier.
3. Re-run `scripts/build-verify-testers.py` after adding new HTTP-verified candidates — do not pad with unverified URLs.

## Sources excluded

- LinkedIn / TikTok — out of scope (no social scraping).
- Y Combinator companies directory — robots.txt disallow.
- General Catalyst /list — robots disallow; portfolio page used instead where applicable.
- Longlist entries without HTTP-verified contact page — majority of 2506 longlist.
- Expansion candidates dropped after HTTP contact check: Sequoia Capital (404) https://www.sequoiacap.com/contact/; Andreessen Horowitz (404) https://a16z.com/contact/; Founders Fund (404) https://foundersfund.com/contact/; Bessemer Venture Partners (500) https://www.bvp.com/contact; Kleiner Perkins (404) https://www.kleinerperkins.com/contact/; First Round Capital (404) https://www.firstround.com/contact; Union Square Ventures (404) https://www.usv.com/contact/; Benchmark (404) https://www.benchmark.com/contact/; Redpoint Ventures (404) https://www.redpoint.com/contact/; Persona (403) https://withpersona.com/contact; Hummingbird (404) https://www.hummingbird.co/contact; Quantexa (404) https://www.quantexa.com/contact-us/; Feedzai (404) https://feedzai.com/contact/; Hawk AI (404) https://www.hawk.ai/contact; OpenCorporates (403) https://opencorporates.com/info/contact; Onfido (Entrust) (403) https://www.entrust.com/contact-us; PitchBook (403) https://www.pitchbook.com/contact; Crunchbase (404) https://about.crunchbase.com/contact/; Harmonic (404) https://www.harmonic.ai/contact; 6sense (403) https://6sense.com/contact-us/; Craft Ventures (404) https://www.craftventures.com/contact; GV (404) https://www.gv.com/contact/; iDenfy (403) https://www.idenfy.com/contact/; Wise (403) https://wise.com/help/contact; Revolut (403) https://www.revolut.com/contact-us … +3 more

## Output files

- `verify-testers-100.json` — ranked tester/buyer list (81 records)
- `verify-testers-outreach.md` — TOP_20 message templates

