import { NoroLogoMark } from "./noro-logo";

export default function NoroPaySection() {
  return (
    <section className="py-16 sm:py-20" id="noro-pay">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#6ea8ff]">Coming next</p>
        <h2 className="mt-3 text-[2rem] font-extrabold tracking-tight text-white sm:text-[2.75rem]">
          NORO is larger than Data.
        </h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#9b98a8]">
          NORO Data is available now. NORO Pay and NORO Card are the next products — private beta,
          not live money and not production issuing.
        </p>
        <pre className="mt-6 overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5 text-[13px] leading-relaxed text-[#c4c2d0]">
{`NORO
├── Data          Available now
│   ├── API
│   ├── Leads
│   └── Intelligence
├── Pay           Coming next / Private Beta
└── Card          Coming next / Private Beta`}
        </pre>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6">
            <span className="inline-flex rounded-full border border-white/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ea8ff]">
              Coming next / Private Beta
            </span>
            <h3 className="mt-4 text-[1.6rem] font-extrabold text-white">NORO Pay</h3>
            <p className="mt-2 text-[15px] font-semibold text-[#c4c2d0]">Pay · Receive · Transfer</p>
            <p className="mt-4 text-[14px] leading-relaxed text-[#9b98a8]">
              Fiat and stablecoins remain a product preview. Eligibility, custody, and live money movement
              are not claimed here. NORO Data is the live product.
            </p>
          </article>
          <article id="noro-card" className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-6">
            <span className="inline-flex rounded-full border border-white/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ea8ff]">
              Coming next / Private Beta
            </span>
            <h3 className="mt-4 text-[1.6rem] font-extrabold text-white">NORO Card</h3>
            <p className="mt-2 text-[15px] font-semibold text-[#c4c2d0]">Instant virtual card experience</p>
            <p className="mt-4 text-[14px] leading-relaxed text-[#9b98a8]">
              Preview only. Production card issuing is not live. Numbers below are a visual mock, not an issued card.
            </p>
            <div className="relative mx-auto mt-6 w-full max-w-[320px]">
              <div
                className="relative aspect-[1.586/1] w-full overflow-hidden rounded-[18px] border border-white/12 p-5"
                style={{
                  background: "linear-gradient(145deg, #14161f 0%, #07080c 42%, #12141c 100%)",
                }}
              >
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <NoroLogoMark size={28} />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9b98a8]">
                      Preview
                    </span>
                  </div>
                  <p className="font-mono text-[16px] tracking-[0.22em] text-white/90">•••• •••• •••• 0000</p>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#6b7280]">Cardholder</p>
                      <p className="mt-1 text-[13px] font-semibold text-white">NORO</p>
                    </div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#6b7280]">Not issued</p>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
