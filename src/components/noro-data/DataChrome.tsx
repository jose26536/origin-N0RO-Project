import Link from "next/link";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";

const NAV = [
  { href: "/data", label: "Product" },
  { href: "/data/docs", label: "Docs" },
  { href: "/data/playground", label: "Playground" },
  { href: "/data/console", label: "Console" },
  { href: "/api/v1/catalog", label: "Catalog" },
];

export function DataChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="nd-root min-h-dvh bg-[#05060a] text-white">
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#05060a]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/data" className="flex items-center gap-2">
            <NoroWordmark size={26} />
            <span className="text-[12px] font-medium tracking-wide text-[#9b98a8]">
              Data
            </span>
          </Link>
          <nav className="flex max-w-[70%] items-center gap-0.5 overflow-x-auto text-[12px] sm:max-w-none sm:gap-1 sm:text-[13px]">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-2.5 py-1.5 text-[#c4c2d0] hover:bg-white/[0.04] hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/data/console"
              className="ml-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-violet-500"
            >
              Get API key
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="border-t border-white/[0.07] py-8 text-center text-[12px] text-[#6b7280]">
        NORO Data · One key · Multiple sources · Normalized data
      </footer>
    </div>
  );
}
