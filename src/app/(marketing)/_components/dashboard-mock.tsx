import Image from "next/image";
import { DASHBOARD_MOCK } from "@/lib/marketing/pipeline-data";

export default function DashboardMock() {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#05060a] shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
      aria-hidden
    >
      <div className="flex items-center gap-2 border-b border-white/[0.08] bg-[#0e1118] px-3 py-2.5">
        <Image
          src="/nor3.png"
          alt=""
          width={56}
          height={56}
          unoptimized
          placeholder="empty"
          className="h-6 w-6 bg-transparent object-contain"
        />
        <span className="text-[11px] font-semibold text-white">NORO</span>
        <span className="ml-auto rounded-full bg-[rgba(52,211,153,0.15)] px-2 py-0.5 text-[9px] font-medium text-[#34d399]">
          Live
        </span>
      </div>

      <div className="flex min-h-[230px]">
        <aside className="hidden w-[118px] shrink-0 border-r border-white/[0.08] bg-[#090b11] p-2.5 sm:block">
          <ul className="space-y-0.5">
            {DASHBOARD_MOCK.modes.map((mode) => {
              const active = mode === DASHBOARD_MOCK.activeMode;
              return (
                <li
                  key={mode}
                  className={`rounded-md px-2 py-1.5 text-[10px] ${
                    active
                      ? "bg-[rgba(168,85,247,0.2)] font-medium text-white shadow-[inset_0_0_0_1px_rgba(168,85,247,0.3)]"
                      : "text-[#6b7280]"
                  }`}
                >
                  {mode}
                </li>
              );
            })}
          </ul>
        </aside>

        <div className="relative flex-1 p-4">
          <div
            className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full blur-3xl"
            style={{
              background:
                "radial-gradient(circle, rgba(168,85,247,0.4), transparent 70%)",
            }}
          />

          <div className="relative mb-3 flex items-center gap-2.5">
            <Image
              src="/nor3.png"
              alt=""
              width={80}
              height={80}
              unoptimized
              placeholder="empty"
              className="h-9 w-9 bg-transparent object-contain"
            />
            <div>
              <p className="text-xs font-semibold text-white">
                {DASHBOARD_MOCK.projectName}
              </p>
              <p className="text-[10px] text-[#9b98a8]">AI Factory Overview</p>
            </div>
          </div>

          <div className="relative grid grid-cols-2 gap-2">
            {DASHBOARD_MOCK.tiles.map((tile) => (
              <div
                key={tile.label}
                className="rounded-xl border border-white/[0.08] bg-[#0e1118] px-3 py-2.5"
              >
                <p className="text-[9px] uppercase tracking-wide text-[#6b7280]">
                  {tile.label}
                </p>
                <p className="mt-1 text-xs font-semibold text-white">{tile.value}</p>
              </div>
            ))}
          </div>

          <div className="relative mt-3 rounded-xl border border-white/[0.08] bg-[#0e1118] px-3 py-3">
            <p className="text-[9px] uppercase tracking-wide text-[#6b7280]">
              Execution Pipeline
            </p>
            <div className="mt-3 flex items-center gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="flex flex-1 items-center gap-1.5">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      i < 5
                        ? "bg-[#a855f7] shadow-[0_0_8px_rgba(168,85,247,0.85)]"
                        : "bg-white/15"
                    }`}
                  />
                  {i < 6 ? (
                    <span
                      className={`h-px flex-1 ${
                        i < 4
                          ? "bg-gradient-to-r from-[#ff2ec8] to-[#6ea8ff]"
                          : "bg-white/12"
                      }`}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
