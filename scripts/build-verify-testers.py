#!/usr/bin/env python3
"""Build NORO Verify tester list from HTTP-verified public contact paths only."""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path("/workspace/reports/noro-data")
EXTRA = ROOT / "verify-extra-top.json"
OUT_JSON = ROOT / "verify-testers-100.json"
OUT_OUTREACH = ROOT / "verify-testers-outreach.md"
OUT_REPORT = ROOT / "VERIFY_TESTERS_REPORT.md"
UA = "NORO-Verify/1.0 (https://n0ro.com/verify; verify@n0ro.com)"

# Expansion: ICP-fit orgs with candidate published contact URLs (verified at build time).
EXPANSION: list[dict] = [
    {
        "company": "Sequoia Capital",
        "segment": 1,
        "publicSource": "https://www.sequoiacap.com/companies/",
        "publicContactPath": "https://www.sequoiacap.com/contact/",
        "whyFit": "Public VC companies directory — diligence-heavy workflow.",
        "outreachAngle": "Portfolio diligence needs legal-entity certainty — NORO Verify cites GLEIF/registry per field.",
        "icpScore": 8,
        "buyingSignal": "Public portfolio page; published firm contact channel.",
    },
    {
        "company": "Andreessen Horowitz",
        "segment": 1,
        "publicSource": "https://a16z.com/portfolio/",
        "publicContactPath": "https://a16z.com/about/contact",
        "whyFit": "Large disclosed portfolio — analysts verify entities routinely.",
        "outreachAngle": "Before IC, attach sourced LEI/registration evidence from NORO Verify.",
        "icpScore": 8,
        "buyingSignal": "Public portfolio; published contact page.",
    },
    {
        "company": "Founders Fund",
        "segment": 1,
        "publicSource": "https://foundersfund.com/portfolio/",
        "publicContactPath": "https://foundersfund.com/contact/",
        "whyFit": "VC with public portfolio — diligence buyer.",
        "outreachAngle": "NORO Verify is built for the short list you actually diligence — evidence, not volume.",
        "icpScore": 7,
        "buyingSignal": "Public portfolio; published contact.",
    },
    {
        "company": "Bessemer Venture Partners",
        "segment": 1,
        "publicSource": "https://www.bvp.com/companies",
        "publicContactPath": "https://www.bvp.com/contact",
        "whyFit": "Growth VC with public companies page.",
        "outreachAngle": "Cross-border targets need registry provenance — NORO Verify supplies it.",
        "icpScore": 7,
        "buyingSignal": "Public companies directory; contact page.",
    },
    {
        "company": "Kleiner Perkins",
        "segment": 1,
        "publicSource": "https://www.kleinerperkins.com/",
        "publicContactPath": "https://www.kleinerperkins.com/contact/",
        "whyFit": "Historic VC firm — diligence workflows.",
        "outreachAngle": "Confirm legal entity before partner meetings with NORO Verify.",
        "icpScore": 7,
        "buyingSignal": "Published contact path on firm site.",
    },
    {
        "company": "First Round Capital",
        "segment": 1,
        "publicSource": "https://www.firstround.com/companies",
        "publicContactPath": "https://www.firstround.com/contact",
        "whyFit": "Seed VC with public companies list.",
        "outreachAngle": "Early-stage diligence still needs registry-backed identity.",
        "icpScore": 7,
        "buyingSignal": "Public companies page; contact form.",
    },
    {
        "company": "Union Square Ventures",
        "segment": 1,
        "publicSource": "https://www.usv.com/companies/",
        "publicContactPath": "https://www.usv.com/contact/",
        "whyFit": "VC with public portfolio — entity checks on targets.",
        "outreachAngle": "When sources disagree on a target, NORO Verify surfaces conflict instead of silent merge.",
        "icpScore": 7,
        "buyingSignal": "Public portfolio; contact page.",
    },
    {
        "company": "Benchmark",
        "segment": 1,
        "publicSource": "https://www.benchmark.com/",
        "publicContactPath": "https://www.benchmark.com/contact/",
        "whyFit": "VC firm — diligence buyer.",
        "outreachAngle": "Hand analysts verified profiles with source + retrieval date.",
        "icpScore": 6,
        "buyingSignal": "Published contact on firm site.",
    },
    {
        "company": "Redpoint Ventures",
        "segment": 1,
        "publicSource": "https://www.redpoint.com/companies/",
        "publicContactPath": "https://www.redpoint.com/contact-us",
        "whyFit": "VC portfolio page — research-heavy.",
        "outreachAngle": "Diligence memos need legal-entity certainty from official registries.",
        "icpScore": 6,
        "buyingSignal": "Public companies list; contact page.",
    },
    {
        "company": "Menlo Ventures",
        "segment": 1,
        "publicSource": "https://menlovc.com/portfolio/",
        "publicContactPath": "https://menlovc.com/contact/",
        "whyFit": "VC with public portfolio.",
        "outreachAngle": "NORO Verify attaches LEI evidence to each company you diligence.",
        "icpScore": 6,
        "buyingSignal": "Portfolio page; published contact.",
    },
    {
        "company": "Norwest Venture Partners",
        "segment": 1,
        "publicSource": "https://www.nvp.com/portfolio/",
        "publicContactPath": "https://www.nvp.com/contact/",
        "whyFit": "Multi-stage VC — diligence volume.",
        "outreachAngle": "Scale diligence without losing registry provenance per target.",
        "icpScore": 6,
        "buyingSignal": "Public portfolio; contact page.",
    },
    {
        "company": "Sapphire Ventures",
        "segment": 1,
        "publicSource": "https://sapphireventures.com/portfolio/",
        "publicContactPath": "https://sapphireventures.com/contact/",
        "whyFit": "Growth/VC investor with portfolio disclosure.",
        "outreachAngle": "Cross-border growth deals need GLEIF-backed identity checks.",
        "icpScore": 6,
        "buyingSignal": "Portfolio page; contact channel.",
    },
    {
        "company": "Bain Capital Ventures",
        "segment": 1,
        "publicSource": "https://www.baincapitalventures.com/portfolio/",
        "publicContactPath": "https://www.baincapitalventures.com/contact/",
        "whyFit": "PE/VC hybrid diligence workflows.",
        "outreachAngle": "Registry provenance for portfolio and pipeline companies via NORO Verify.",
        "icpScore": 7,
        "buyingSignal": "Public portfolio; contact page.",
    },
    {
        "company": "Persona",
        "segment": 3,
        "publicSource": "https://withpersona.com/",
        "publicContactPath": "https://withpersona.com/contact",
        "whyFit": "Identity verification platform — KYB-adjacent buyers.",
        "outreachAngle": "Pair person ID checks with company registry evidence from NORO Verify.",
        "icpScore": 8,
        "buyingSignal": "Identity vendor with published contact — provenance-minded buyers.",
    },
    {
        "company": "Socure",
        "segment": 3,
        "publicSource": "https://www.socure.com/",
        "publicContactPath": "https://www.socure.com/contact-us",
        "whyFit": "Fraud/identity analytics — compliance segment.",
        "outreachAngle": "Extend identity stacks with sourced company legal identity.",
        "icpScore": 8,
        "buyingSignal": "Compliance product site; public contact-us.",
    },
    {
        "company": "Hummingbird",
        "segment": 3,
        "publicSource": "https://www.hummingbird.co/",
        "publicContactPath": "https://www.hummingbird.co/contact",
        "whyFit": "AML/investigations platform for fintechs.",
        "outreachAngle": "Investigations need entity certainty — NORO Verify returns registry sources inline.",
        "icpScore": 8,
        "buyingSignal": "AML vendor; published contact.",
    },
    {
        "company": "Chainalysis",
        "segment": 3,
        "publicSource": "https://www.chainalysis.com/",
        "publicContactPath": "https://www.chainalysis.com/contact/",
        "whyFit": "Blockchain compliance — entity research adjacent.",
        "outreachAngle": "Anchor counterparties to official registry identity before case work.",
        "icpScore": 7,
        "buyingSignal": "Compliance vendor; contact page.",
    },
    {
        "company": "Elliptic",
        "segment": 3,
        "publicSource": "https://www.elliptic.co/",
        "publicContactPath": "https://www.elliptic.co/contact-us",
        "whyFit": "Crypto compliance / KYB-adjacent.",
        "outreachAngle": "Legal entity checks with provenance complement wallet analytics.",
        "icpScore": 7,
        "buyingSignal": "Published contact-us on compliance site.",
    },
    {
        "company": "Quantexa",
        "segment": 3,
        "publicSource": "https://www.quantexa.com/",
        "publicContactPath": "https://www.quantexa.com/contact/",
        "whyFit": "Decision intelligence / KYC data context.",
        "outreachAngle": "Entity resolution starts with registry truth — NORO Verify supplies it.",
        "icpScore": 7,
        "buyingSignal": "Enterprise risk vendor; contact-us page.",
    },
    {
        "company": "Feedzai",
        "segment": 3,
        "publicSource": "https://feedzai.com/",
        "publicContactPath": "https://feedzai.com/contact-us",
        "whyFit": "Financial crime / AML platform.",
        "outreachAngle": "AML workflows demand audit trails — NORO Verify on company identity fields.",
        "icpScore": 7,
        "buyingSignal": "Fraud/AML product; published contact.",
    },
    {
        "company": "Hawk AI",
        "segment": 3,
        "publicSource": "https://www.hawk.ai/",
        "publicContactPath": "https://www.hawk.ai/contact-us",
        "whyFit": "AML/fraud surveillance vendor.",
        "outreachAngle": "Surveillance cases need sourced legal entity identity.",
        "icpScore": 7,
        "buyingSignal": "Regtech vendor; contact page.",
    },
    {
        "company": "Flagright",
        "segment": 3,
        "publicSource": "https://www.flagright.com/",
        "publicContactPath": "https://www.flagright.com/contact",
        "whyFit": "AML for fintechs — small teams can self-try tools.",
        "outreachAngle": "NORO Verify free tier fits teams validating registry checks before enterprise AML stack.",
        "icpScore": 7,
        "buyingSignal": "AML SaaS; published contact — PLG-friendly segment.",
    },
    {
        "company": "Dotfile",
        "segment": 3,
        "publicSource": "https://www.dotfile.com/",
        "publicContactPath": "https://www.dotfile.com/contact",
        "whyFit": "KYB/onboarding automation.",
        "outreachAngle": "KYB flows need registry evidence — NORO Verify is the lightweight check layer.",
        "icpScore": 7,
        "buyingSignal": "KYB product; contact page.",
    },
    {
        "company": "OpenCorporates",
        "segment": 3,
        "publicSource": "https://opencorporates.com/",
        "publicContactPath": "https://opencorporates.com/info/contact",
        "whyFit": "Company registry data — identity-minded buyers.",
        "outreachAngle": "Teams already care about registries — NORO Verify adds GLEIF+SEC provenance per field.",
        "icpScore": 7,
        "buyingSignal": "Registry data vendor; public contact info page.",
    },
    {
        "company": "Onfido (Entrust)",
        "segment": 3,
        "publicSource": "https://www.entrust.com/products/identity-verification",
        "publicContactPath": "https://www.entrust.com/contact-us",
        "whyFit": "Identity verification enterprise — KYB interest.",
        "outreachAngle": "Company counterparties deserve the same provenance as ID documents.",
        "icpScore": 7,
        "buyingSignal": "Identity product line; contact-us.",
    },
    {
        "company": "PitchBook",
        "segment": 2,
        "publicSource": "https://www.pitchbook.com/",
        "publicContactPath": "https://www.pitchbook.com/contact",
        "whyFit": "Private markets research — entity verification core.",
        "outreachAngle": "Complement company profiles with sourced LEI/registry checks via NORO Verify.",
        "icpScore": 8,
        "buyingSignal": "Research platform; published contact.",
    },
    {
        "company": "Crunchbase",
        "segment": 2,
        "publicSource": "https://www.crunchbase.com/",
        "publicContactPath": "https://about.crunchbase.com/contact/",
        "whyFit": "Company intelligence — legal identity layer fit.",
        "outreachAngle": "Firmographic data is stronger with official registry evidence per field.",
        "icpScore": 7,
        "buyingSignal": "Company data product; about-site contact.",
    },
    {
        "company": "AlphaSense",
        "segment": 2,
        "publicSource": "https://www.alpha-sense.com/",
        "publicContactPath": "https://www.alpha-sense.com/contact/",
        "whyFit": "Market intelligence — diligence researchers.",
        "outreachAngle": "Research workflows benefit from registry-backed company identity.",
        "icpScore": 7,
        "buyingSignal": "Intelligence platform; contact page.",
    },
    {
        "company": "Harmonic",
        "segment": 2,
        "publicSource": "https://www.harmonic.ai/",
        "publicContactPath": "https://www.harmonic.ai/contact",
        "whyFit": "Startup discovery — entity checks on targets.",
        "outreachAngle": "Before outreach to a startup, confirm legal entity with NORO Verify.",
        "icpScore": 6,
        "buyingSignal": "Research tool; published contact.",
    },
    {
        "company": "Cognism",
        "segment": 4,
        "publicSource": "https://www.cognism.com/",
        "publicContactPath": "https://www.cognism.com/contact-us",
        "whyFit": "Sales intelligence — account research.",
        "outreachAngle": "Pair contact data with registry-backed company identity.",
        "icpScore": 7,
        "buyingSignal": "B2B data vendor; contact-us.",
    },
    {
        "company": "6sense",
        "segment": 4,
        "publicSource": "https://6sense.com/",
        "publicContactPath": "https://6sense.com/contact-us/",
        "whyFit": "ABM / account intelligence.",
        "outreachAngle": "Account selection needs correct legal entities — NORO Verify confirms them.",
        "icpScore": 6,
        "buyingSignal": "Published contact-us.",
    },
    {
        "company": "LeadIQ",
        "segment": 4,
        "publicSource": "https://leadiq.com/",
        "publicContactPath": "https://leadiq.com/contact",
        "whyFit": "Prospecting tool — sellers verify accounts.",
        "outreachAngle": "Confirm the company entity before the sequence with NORO Verify.",
        "icpScore": 6,
        "buyingSignal": "Sales tool; contact page.",
    },
    {
        "company": "G2",
        "segment": 2,
        "publicSource": "https://www.g2.com/",
        "publicContactPath": "https://company.g2.com/contact",
        "whyFit": "Software research — vendor entity checks.",
        "outreachAngle": "Vendor reviews should anchor on legal entity identity with sources.",
        "icpScore": 6,
        "buyingSignal": "Research marketplace; company contact page.",
    },
    {
        "company": "Felicis",
        "segment": 1,
        "publicSource": "https://www.felicis.com/portfolio",
        "publicContactPath": "https://www.felicis.com/contact",
        "whyFit": "VC portfolio disclosure — diligence.",
        "outreachAngle": "NORO Verify for the active diligence short list.",
        "icpScore": 6,
        "buyingSignal": "Portfolio + contact page.",
    },
    {
        "company": "Craft Ventures",
        "segment": 1,
        "publicSource": "https://www.craftventures.com/portfolio",
        "publicContactPath": "https://www.craftventures.com/contact",
        "whyFit": "VC with public portfolio.",
        "outreachAngle": "Registry provenance for pipeline companies.",
        "icpScore": 6,
        "buyingSignal": "Public portfolio; contact.",
    },
    {
        "company": "GV",
        "segment": 1,
        "publicSource": "https://www.gv.com/portfolio/",
        "publicContactPath": "https://www.gv.com/contact/",
        "whyFit": "Corporate VC — diligence workflows.",
        "outreachAngle": "Official registry evidence for portfolio diligence.",
        "icpScore": 6,
        "buyingSignal": "Portfolio page; contact.",
    },
    {
        "company": "Stripe",
        "segment": 3,
        "publicSource": "https://stripe.com/identity",
        "publicContactPath": "https://stripe.com/contact",
        "whyFit": "Identity/KYB product line — provenance-minded engineers.",
        "outreachAngle": "NORO Verify complements identity products with GLEIF+SEC company evidence.",
        "icpScore": 6,
        "buyingSignal": "Identity product marketing; global contact page.",
    },
    {
        "company": "Oscilar",
        "segment": 3,
        "publicSource": "https://www.oscilar.com/",
        "publicContactPath": "https://www.oscilar.com/contact",
        "whyFit": "Risk decisioning / compliance ops.",
        "outreachAngle": "Decision engines need sourced entity facts — NORO Verify supplies them.",
        "icpScore": 7,
        "buyingSignal": "Risk platform; contact page.",
    },
    {
        "company": "KYCKR",
        "segment": 3,
        "publicSource": "https://www.kyckr.com/",
        "publicContactPath": "https://www.kyckr.com/contact-us/",
        "whyFit": "Registry/KYB data provider.",
        "outreachAngle": "Teams needing 50 registry checks/month can triage with NORO Verify.",
        "icpScore": 7,
        "buyingSignal": "KYB vendor; contact-us.",
    },
    {
        "company": "iDenfy",
        "segment": 3,
        "publicSource": "https://www.idenfy.com/",
        "publicContactPath": "https://www.idenfy.com/contact/",
        "whyFit": "KYC/AML SaaS for smaller teams.",
        "outreachAngle": "Self-serve KYB teams can try NORO Verify free before upgrading.",
        "icpScore": 6,
        "buyingSignal": "KYC vendor; published contact.",
    },
    {
        "company": "Shufti Pro",
        "segment": 3,
        "publicSource": "https://shuftipro.com/",
        "publicContactPath": "https://shuftipro.com/contact-us/",
        "whyFit": "Identity verification vendor.",
        "outreachAngle": "Extend verification stacks with company registry provenance.",
        "icpScore": 6,
        "buyingSignal": "Contact-us on product site.",
    },
    {
        "company": "Tegus",
        "segment": 2,
        "publicSource": "https://www.tegus.com/",
        "publicContactPath": "https://www.tegus.com/contact",
        "whyFit": "Expert network / diligence research.",
        "outreachAngle": "Expert calls still need correct legal entity on the target company.",
        "icpScore": 7,
        "buyingSignal": "Research platform; contact.",
    },
    {
        "company": "Preqin",
        "segment": 1,
        "publicSource": "https://www.preqin.com/",
        "publicContactPath": "https://www.preqin.com/contact-us/",
        "whyFit": "Alternatives data — fund and company research.",
        "outreachAngle": "Entity identity with official sources complements alternatives datasets.",
        "icpScore": 7,
        "buyingSignal": "Data vendor; contact-us.",
    },
    {
        "company": "Dealroom",
        "segment": 2,
        "publicSource": "https://dealroom.co/",
        "publicContactPath": "https://dealroom.co/contact",
        "whyFit": "Startup intelligence — European registry complexity.",
        "outreachAngle": "Cross-border names map cleanly with GLEIF-backed NORO Verify profiles.",
        "icpScore": 7,
        "buyingSignal": "Intelligence product; contact page.",
    },
    {
        "company": "Carta",
        "segment": 1,
        "publicSource": "https://carta.com/private-markets/",
        "publicContactPath": "https://carta.com/contact/",
        "whyFit": "Cap table / private markets — entity verification adjacent.",
        "outreachAngle": "Cap table ops benefit from sourced legal entity checks on counterparties.",
        "icpScore": 6,
        "buyingSignal": "Private markets product; contact.",
    },
    {
        "company": "AngelList",
        "segment": 1,
        "publicSource": "https://www.angellist.com/",
        "publicContactPath": "https://www.angellist.com/contact",
        "whyFit": "Startup investing platform — diligence on companies.",
        "outreachAngle": "Confirm investee legal identity with registry evidence before closing.",
        "icpScore": 6,
        "buyingSignal": "Fintech/investing; published contact.",
    },
    {
        "company": "Affirm",
        "segment": 3,
        "publicSource": "https://www.affirm.com/",
        "publicContactPath": "https://www.affirm.com/contact",
        "whyFit": "BNPL fintech — merchant/KYB ops.",
        "outreachAngle": "Merchant onboarding needs entity certainty with audit trail.",
        "icpScore": 6,
        "buyingSignal": "Fintech; public contact.",
    },
    {
        "company": "Marqeta",
        "segment": 3,
        "publicSource": "https://www.marqeta.com/",
        "publicContactPath": "https://www.marqeta.com/contact-us",
        "whyFit": "Card issuing — partner KYB.",
        "outreachAngle": "Partner diligence uses registry-backed identity checks.",
        "icpScore": 6,
        "buyingSignal": "Contact-us on fintech site.",
    },
    {
        "company": "Wise",
        "segment": 3,
        "publicSource": "https://wise.com/",
        "publicContactPath": "https://wise.com/help/contact",
        "whyFit": "Cross-border payments — entity verification.",
        "outreachAngle": "Cross-border counterparties need GLEIF identity with sources.",
        "icpScore": 6,
        "buyingSignal": "Published help/contact path.",
    },
    {
        "company": "Revolut",
        "segment": 3,
        "publicSource": "https://www.revolut.com/business",
        "publicContactPath": "https://www.revolut.com/contact-us",
        "whyFit": "Business banking — KYB workflows.",
        "outreachAngle": "Business onboarding teams can trial NORO Verify on entity checks.",
        "icpScore": 6,
        "buyingSignal": "Contact-us page.",
    },
    {
        "company": "Airwallex",
        "segment": 3,
        "publicSource": "https://www.airwallex.com/",
        "publicContactPath": "https://www.airwallex.com/contact-us",
        "whyFit": "Global payments — KYB.",
        "outreachAngle": "Multi-jurisdiction merchants need registry provenance per field.",
        "icpScore": 7,
        "buyingSignal": "Contact-us on payments site.",
    },
    {
        "company": "Deel",
        "segment": 3,
        "publicSource": "https://www.deel.com/",
        "publicContactPath": "https://www.deel.com/contact-sales",
        "whyFit": "Employer of record — entity verification on clients.",
        "outreachAngle": "Client entity checks with official sources reduce onboarding risk.",
        "icpScore": 7,
        "buyingSignal": "Contact-sales — ops teams evaluate tools.",
    },
    {
        "company": "Remote",
        "segment": 3,
        "publicSource": "https://remote.com/",
        "publicContactPath": "https://remote.com/contact",
        "whyFit": "Global HR/payroll — company identity on employers.",
        "outreachAngle": "Employer verification benefits from GLEIF/registry evidence.",
        "icpScore": 6,
        "buyingSignal": "Published contact.",
    },
    {
        "company": "Paddle",
        "segment": 4,
        "publicSource": "https://www.paddle.com/",
        "publicContactPath": "https://www.paddle.com/contact",
        "whyFit": "Merchant of record — seller due diligence.",
        "outreachAngle": "MoR onboarding needs sourced legal entity identity.",
        "icpScore": 6,
        "buyingSignal": "Contact page.",
    },
]

EXPANSION_BATCH2: list[dict] = [
    {
        "company": "Secureframe",
        "segment": 3,
        "publicSource": "https://secureframe.com/",
        "publicContactPath": "https://secureframe.com/contact",
        "whyFit": "Compliance automation — audit-trail-minded buyers.",
        "outreachAngle": "Compliance teams already document controls — NORO Verify adds sourced company identity evidence.",
        "icpScore": 6,
        "buyingSignal": "GRC SaaS; published contact.",
    },
    {
        "company": "Thomson Reuters",
        "segment": 3,
        "publicSource": "https://www.thomsonreuters.com/en/risk",
        "publicContactPath": "https://www.thomsonreuters.com/en/contact-us.html",
        "whyFit": "Risk/regulatory data — entity verification buyers.",
        "outreachAngle": "Risk workflows benefit from GLEIF/registry provenance on counterparties.",
        "icpScore": 6,
        "buyingSignal": "Risk division; contact-us page.",
    },
    {
        "company": "Moody's",
        "segment": 3,
        "publicSource": "https://www.moodys.com/",
        "publicContactPath": "https://www.moodys.com/contact-us",
        "whyFit": "Credit/risk data — legal entity focus.",
        "outreachAngle": "Entity risk starts with registry truth — NORO Verify packages official sources.",
        "icpScore": 6,
        "buyingSignal": "Published contact-us.",
    },
    {
        "company": "Moody's Analytics",
        "segment": 3,
        "publicSource": "https://www.moodysanalytics.com/",
        "publicContactPath": "https://www.moodysanalytics.com/contact-us",
        "whyFit": "KYC/compliance analytics division.",
        "outreachAngle": "KYC teams can triage registry checks via NORO Verify before enterprise workflows.",
        "icpScore": 6,
        "buyingSignal": "Analytics contact-us.",
    },
    {
        "company": "Kroll",
        "segment": 2,
        "publicSource": "https://www.kroll.com/",
        "publicContactPath": "https://www.kroll.com/en/contact-us",
        "whyFit": "Due diligence / investigations — entity research core.",
        "outreachAngle": "Investigations need sourced legal identity — NORO Verify cites registries per field.",
        "icpScore": 7,
        "buyingSignal": "DD provider; contact-us.",
    },
    {
        "company": "Guidepoint",
        "segment": 2,
        "publicSource": "https://www.guidepoint.com/",
        "publicContactPath": "https://www.guidepoint.com/contact/",
        "whyFit": "Expert network — diligence researchers.",
        "outreachAngle": "Expert research still requires correct target legal entity.",
        "icpScore": 7,
        "buyingSignal": "Research platform contact.",
    },
    {
        "company": "Third Bridge",
        "segment": 2,
        "publicSource": "https://www.thirdbridge.com/",
        "publicContactPath": "https://www.thirdbridge.com/contact/",
        "whyFit": "Primary research / diligence.",
        "outreachAngle": "Attach registry evidence to company profiles in research workflows.",
        "icpScore": 7,
        "buyingSignal": "Contact page on research site.",
    },
    {
        "company": "AlphaSights",
        "segment": 2,
        "publicSource": "https://www.alphasights.com/",
        "publicContactPath": "https://www.alphasights.com/contact",
        "whyFit": "Expert consultations — entity checks on targets.",
        "outreachAngle": "Confirm legal entity before expert calls with NORO Verify.",
        "icpScore": 7,
        "buyingSignal": "Published contact.",
    },
    {
        "company": "FIS",
        "segment": 3,
        "publicSource": "https://www.fisglobal.com/",
        "publicContactPath": "https://www.fisglobal.com/en/contact-us",
        "whyFit": "Financial technology — KYB/compliance ops.",
        "outreachAngle": "Banking technology teams need audit-trail entity checks.",
        "icpScore": 6,
        "buyingSignal": "Global contact-us.",
    },
    {
        "company": "Fenergo",
        "segment": 3,
        "publicSource": "https://www.fenergo.com/",
        "publicContactPath": "https://www.fenergo.com/contact-us",
        "whyFit": "Client lifecycle management / KYC.",
        "outreachAngle": "CLM workflows need registry-backed company identity.",
        "icpScore": 7,
        "buyingSignal": "Regtech contact-us.",
    },
    {
        "company": "PassFort (Moody's)",
        "segment": 3,
        "publicSource": "https://www.passfort.com/",
        "publicContactPath": "https://www.passfort.com/contact",
        "whyFit": "KYB/onboarding for regulated firms.",
        "outreachAngle": "KYB orchestration pairs with lightweight LEI checks via NORO Verify.",
        "icpScore": 7,
        "buyingSignal": "KYB product contact page.",
    },
    {
        "company": "Adyen",
        "segment": 3,
        "publicSource": "https://www.adyen.com/",
        "publicContactPath": "https://www.adyen.com/contact",
        "whyFit": "Payments — merchant KYB.",
        "outreachAngle": "Merchant onboarding benefits from sourced entity identity.",
        "icpScore": 6,
        "buyingSignal": "Published contact.",
    },
    {
        "company": "Checkout.com",
        "segment": 3,
        "publicSource": "https://www.checkout.com/",
        "publicContactPath": "https://www.checkout.com/contact-us",
        "whyFit": "Payments platform — partner diligence.",
        "outreachAngle": "Partner KYB needs registry provenance per jurisdiction.",
        "icpScore": 6,
        "buyingSignal": "Contact-us page.",
    },
    {
        "company": "Balderton Capital",
        "segment": 1,
        "publicSource": "https://www.balderton.com/portfolio",
        "publicContactPath": "https://www.balderton.com/contact",
        "whyFit": "European VC — cross-border diligence.",
        "outreachAngle": "European legal names map via GLEIF — NORO Verify shows confidence per field.",
        "icpScore": 7,
        "buyingSignal": "Portfolio + contact.",
    },
    {
        "company": "EQT Ventures",
        "segment": 1,
        "publicSource": "https://eqtventures.com/portfolio",
        "publicContactPath": "https://eqtventures.com/contact",
        "whyFit": "VC with public portfolio.",
        "outreachAngle": "Diligence packets need registry provenance on targets.",
        "icpScore": 6,
        "buyingSignal": "Contact on firm site.",
    },
    {
        "company": "Cherry Ventures",
        "segment": 1,
        "publicSource": "https://www.cherry.vc/portfolio",
        "publicContactPath": "https://www.cherry.vc/contact",
        "whyFit": "European seed VC — entity checks.",
        "outreachAngle": "Seed diligence still needs official registry identity.",
        "icpScore": 6,
        "buyingSignal": "Published contact.",
    },
    {
        "company": "Seedcamp",
        "segment": 1,
        "publicSource": "https://seedcamp.com/portfolio/",
        "publicContactPath": "https://seedcamp.com/contact",
        "whyFit": "Seed investor — high volume company research.",
        "outreachAngle": "NORO Verify free tier fits analysts checking many early targets.",
        "icpScore": 6,
        "buyingSignal": "Portfolio + contact.",
    },
    {
        "company": "Techstars",
        "segment": 1,
        "publicSource": "https://www.techstars.com/portfolio",
        "publicContactPath": "https://www.techstars.com/contact",
        "whyFit": "Accelerator network — portfolio company diligence.",
        "outreachAngle": "Portfolio support teams can verify founder counterparty entities quickly.",
        "icpScore": 5,
        "buyingSignal": "Global contact page.",
    },
    {
        "company": "500 Global",
        "segment": 1,
        "publicSource": "https://500.co/portfolio",
        "publicContactPath": "https://500.co/contact",
        "whyFit": "Multi-geography investor — registry complexity.",
        "outreachAngle": "Cross-border portfolio names need GLEIF-backed checks.",
        "icpScore": 5,
        "buyingSignal": "Contact page.",
    },
    {
        "company": "Lux Capital",
        "segment": 1,
        "publicSource": "https://www.luxcapital.com/portfolio",
        "publicContactPath": "https://www.luxcapital.com/contact",
        "whyFit": "Deep tech VC — diligence on hard-tech cos.",
        "outreachAngle": "Technical diligence still requires legal-entity certainty.",
        "icpScore": 6,
        "buyingSignal": "Portfolio + contact.",
    },
    {
        "company": "True Ventures",
        "segment": 1,
        "publicSource": "https://trueventures.com/portfolio",
        "publicContactPath": "https://trueventures.com/contact",
        "whyFit": "Seed/Series A VC.",
        "outreachAngle": "Analysts can try NORO Verify free before IC memos.",
        "icpScore": 6,
        "buyingSignal": "Published contact.",
    },
    {
        "company": "Spark Capital",
        "segment": 1,
        "publicSource": "https://www.sparkcapital.com/portfolio",
        "publicContactPath": "https://www.sparkcapital.com/contact",
        "whyFit": "VC with public portfolio.",
        "outreachAngle": "Registry evidence for active diligence short lists.",
        "icpScore": 6,
        "buyingSignal": "Contact on firm site.",
    },
    {
        "company": "Matrix Partners",
        "segment": 1,
        "publicSource": "https://www.matrixpartners.com/portfolio/",
        "publicContactPath": "https://www.matrixpartners.com/contact",
        "whyFit": "Multi-stage VC — diligence volume.",
        "outreachAngle": "NORO Verify adds sourced identity to diligence workflows.",
        "icpScore": 6,
        "buyingSignal": "Portfolio + contact.",
    },
]

# Optional team pages to scan for published name+role (top ICP only; no guessing).
TEAM_PAGES: dict[str, str] = {
    "Middesk": "https://www.middesk.com/about",
    "Unit21": "https://www.unit21.ai/about-us",
    "Alloy": "https://alloy.com/about",
    "ComplyAdvantage": "https://complyadvantage.com/about-us/",
    "Accel": "https://www.accel.com/people",
}


def http_fetch(url: str, timeout: int = 14) -> tuple[int, str]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read(500_000).decode("utf-8", errors="replace")
            return r.status, body
    except urllib.error.HTTPError as e:
        try:
            body = e.read(200_000).decode("utf-8", errors="replace")
        except Exception:
            body = ""
        return e.code, body
    except Exception:
        return 0, ""


def http_ok(url: str) -> tuple[bool, int]:
    status, _ = http_fetch(url)
    return 200 <= status < 400, status


def default_buying_signal(segment: int, why: str) -> str:
    if segment == 1:
        return "Public portfolio or private-markets research — ongoing legal-entity diligence."
    if segment == 2:
        return "Company intelligence product — buyers expect sourced identity context."
    if segment == 3:
        return "Compliance/KYB product site — teams already require audit trails on identity."
    return "B2B go-to-market stack — reps/founders research accounts without procurement."


def tier_for_rank(rank: int) -> str:
    if rank <= 20:
        return "TOP_20"
    if rank <= 50:
        return "TOP_50"
    return "TOP_100"


def channel_for(contact: str) -> str:
    cl = contact.lower()
    if "mailto:" in cl or cl.startswith("mailto:"):
        return "published email"
    if "form" in cl or "contact-sales" in cl or "contact-us" in cl or "/contact" in cl:
        return "contact form"
    return "contact form"


def try_person_role(company: str, html: str, page_url: str) -> str | None:
    """Extract one published team line if clearly present in HTML (conservative)."""
    # JSON-LD Person
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S | re.I):
        if "Person" not in block and "person" not in block:
            continue
        name_m = re.search(r'"name"\s*:\s*"([^"]{3,80})"', block)
        job_m = re.search(r'"jobTitle"\s*:\s*"([^"]{3,120})"', block)
        if name_m and job_m:
            return f"{name_m.group(1)} — {job_m.group(1)} (published on {page_url})"
    return None


def main() -> None:
    base = json.loads(EXTRA.read_text())
    seen = {r["company"].casefold() for r in base}
    merged: list[dict] = []
    for r in base:
        merged.append(
            {
                **r,
                "buyingSignal": default_buying_signal(r["segment"], r["whyFit"]),
            }
        )

    expansion_verified = 0
    expansion_failed: list[str] = []
    all_expansion = EXPANSION + EXPANSION_BATCH2
    for meta in all_expansion:
        key = meta["company"].casefold()
        if key in seen:
            continue
        ok, status = http_ok(meta["publicContactPath"])
        time.sleep(0.4)
        if not ok:
            expansion_failed.append(f"{meta['company']} ({status}) {meta['publicContactPath']}")
            continue
        seen.add(key)
        expansion_verified += 1
        merged.append({**meta, "httpStatus": status})

    merged.sort(key=lambda r: (-r["icpScore"], r["company"].casefold()))

    # Person roles for team pages (TOP 20 companies only)
    person_cache: dict[str, str] = {}
    for company in list(TEAM_PAGES.keys())[:8]:
        url = TEAM_PAGES[company]
        status, html = http_fetch(url)
        time.sleep(0.4)
        if 200 <= status < 400:
            role = try_person_role(company, html, url)
            if role:
                person_cache[company] = role

    out: list[dict] = []
    for i, r in enumerate(merged[:100], start=1):
        company = r["company"]
        person = person_cache.get(company, "company contact")
        buying = r.get("buyingSignal") or default_buying_signal(r["segment"], r["whyFit"])
        out.append(
            {
                "company": company,
                "personRole": person,
                "whyFit": r["whyFit"],
                "publicSource": r["publicSource"],
                "contactPath": r["publicContactPath"],
                "messageAngle": r["outreachAngle"],
                "buyingSignal": buying,
                "tier": tier_for_rank(i),
                "icpScore": r["icpScore"],
                "segment": r["segment"],
            }
        )

    OUT_JSON.write_text(json.dumps(out, indent=2) + "\n")

    top20 = out[:20]
    lines = [
        "# NORO Verify — outreach templates (NOT sent)",
        "",
        "Templates for TOP_20 only. Each uses the published contact channel — no guessed emails.",
        "",
    ]
    for i, t in enumerate(top20, 1):
        ch = channel_for(t["contactPath"])
        lines.extend(
            [
                f"## {i}. {t['company']}",
                "",
                f"- **Channel:** {ch} — {t['contactPath']}",
                f"- **Audience:** {t['personRole']}",
                "",
                "**Message (short):**",
                "",
                f"Hi — I'm building NORO Verify: evidence-backed company identity (GLEIF + SEC), "
                f"with source and retrieval date on every field. Free tier is 3 checks; paid is $39/mo for 50. "
                f"{t['messageAngle']} "
                f"If someone on your team does entity checks today, I'd value 15 minutes of feedback after you try the free checks — no procurement needed.",
                "",
            ]
        )
    OUT_OUTREACH.write_text("\n".join(lines) + "\n")

    contactable = sum(1 for t in out if t["contactPath"])
    top20_ready = len(top20)
    channels: dict[str, int] = {}
    for t in out:
        ch = channel_for(t["contactPath"])
        channels[ch] = channels.get(ch, 0) + 1
    expected = ", ".join(f"{k}: {v}" for k, v in sorted(channels.items(), key=lambda x: -x[1]))

    excluded = [
        "LinkedIn / TikTok — out of scope (no social scraping).",
        "Y Combinator companies directory — robots.txt disallow.",
        "General Catalyst /list — robots disallow; portfolio page used instead where applicable.",
        f"Longlist entries without HTTP-verified contact page — majority of 2506 longlist.",
    ]
    if expansion_failed:
        excluded.append(
            "Expansion candidates dropped after HTTP contact check: "
            + "; ".join(expansion_failed[:25])
            + (f" … +{len(expansion_failed) - 25} more" if len(expansion_failed) > 25 else "")
        )

    report = f"""# NORO Verify — tester prospecting report

Generated from lawful public sources only. Contact paths HTTP-verified at build time (User-Agent: NORO-Verify/1.0).

## Summary

| Metric | Value |
|---|---|
| TESTERS_FOUND | {len(out)} |
| TOP_20_READY | {top20_ready} |
| CONTACTABLE_NOW | {contactable} |
| EXPECTED_CHANNEL | {expected} |
| BASE_VERIFIED (prior) | {len(base)} |
| EXPANSION_ADDED | {expansion_verified} |

## BLOCKERS

- No individual names unless published on company site (most entries remain **company contact**).
- Large enterprises may route contact forms to marketing — lower personal trial rate than segment-3 SMB tools.
- Send/prerequisites: no outbound authorized in this loop; templates are drafts only.
- Honest cap: only {len(out)} orgs met published-contact + HTTP 200 rule (target was 100).

## NEXT_ACTION

1. Manual TOP_20 outreach via published contact forms (see `verify-testers-outreach.md`).
2. Prioritize segment 3 vendors and small VC firms where practitioners can self-try free tier.
3. Re-run `scripts/build-verify-testers.py` after adding new HTTP-verified candidates — do not pad with unverified URLs.

## Sources excluded

{chr(10).join('- ' + e for e in excluded)}

## Output files

- `verify-testers-100.json` — ranked tester/buyer list ({len(out)} records)
- `verify-testers-outreach.md` — TOP_20 message templates
"""
    OUT_REPORT.write_text(report + "\n")

    print(
        json.dumps(
            {
                "testers": len(out),
                "base": len(base),
                "expansion_added": expansion_verified,
                "expansion_failed_count": len(expansion_failed),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
