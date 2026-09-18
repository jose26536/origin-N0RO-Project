import { NoroLogoMark } from "./noro-logo";

export default function NoroPaySection() {
  return (
    <section className="py-16 sm:py-20" id="noro-pay">
      <div className="mx-auto grid max-w-[1180px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#0e1118] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ea8ff]">
            Coming next
          </span>
          <h2 className="mt-5 text-[2.4rem] font-extrabold tracking-tight text-white sm:text-[3.1rem]">
            NORO Pay
          </h2>
          <p className="mt-3 text-[1.35rem] font-semibold text-[#c4c2d0]">Money without borders.</p>
          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-[#9b98a8]">
            Receive. Hold. Convert. Send. Spend. Fiat and stablecoins. Virtual cards. Global
            transfers. This section is a product preview — not production financial availability.
            Eligibility, custody, and card issuing are not claimed here.
          </p>
          <p className="mt-4 text-[12px] uppercase tracking-[0.14em] text-[#6b7280]">
            Private beta / sandbox status. NORO Data is the live product.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-[420px]">
          <div
            className="absolute -inset-8 rounded-full opacity-70 blur-3xl"
            aria-hidden
            style={{
              background:
                "radial-gradient(circle, rgba(168,85,247,0.28) 0%, rgba(110,168,255,0.16) 45%, transparent 70%)",
            }}
          />
          <div
            className="relative aspect-[1.586/1] w-full overflow-hidden rounded-[22px] border border-white/12 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.55)]"
            style={{
              background:
                "linear-gradient(145deg, #14161f 0%, #07080c 42%, #12141c 100%)",
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-80"
              aria-hidden
              style={{
                background:
                  "linear-gradient(115deg, transparent 20%, rgba(110,168,255,0.16) 48%, rgba(168,85,247,0.18) 72%, transparent 90%)",
              }}
            />
            <div className="relative flex h-full flex-col justify-between">
              <div className="flex items-center justify-between">
                <NoroLogoMark size={36} />
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9b98a8]">
                  Virtual
                </span>
              </div>
              <p className="font-mono text-[18px] tracking-[0.22em] text-white/90">•••• •••• •••• 0000</p>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#6b7280]">Cardholder</p>
                  <p className="mt-1 text-[13px] font-semibold text-white">NORO</p>
                </div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#6b7280]">Preview only</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
