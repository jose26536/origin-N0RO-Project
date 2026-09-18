import Image from "next/image";

type Props = {
  size?: number;
  className?: string;
  priority?: boolean;
  showWord?: boolean;
};

/** Official NORO mark — transparent PNG, no wrapper chrome. */
export function NoroLogoMark({
  size = 32,
  className = "",
  priority = false,
}: Omit<Props, "showWord">) {
  return (
    <span className="inline-flex shrink-0 overflow-hidden" style={{ width: size, height: size }}>
      <Image
        src="/nor3.png"
        alt="NORO"
        width={size}
        height={size}
        priority={priority}
        unoptimized
        placeholder="empty"
        className={`bg-transparent object-contain ${className}`}
        style={{ width: size, height: size, maxWidth: size, maxHeight: size }}
        sizes={`${Math.max(size * 2, 64)}px`}
      />
    </span>
  );
}

export function NoroWordmark({
  size = 32,
  className = "",
  priority = false,
  showWord = true,
}: Props) {
  return (
    <span className={`inline-flex items-center gap-2.5 bg-transparent ${className}`}>
      <NoroLogoMark size={size} priority={priority} />
      {showWord ? (
        <span className="text-[15px] font-semibold tracking-tight text-white">
          NORO
        </span>
      ) : null}
    </span>
  );
}
