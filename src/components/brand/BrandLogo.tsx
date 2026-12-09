import Link from "next/link";

export function BrandLogo({
  href = "/",
  subtitle,
  size = "md",
  theme = "light",
}: {
  href?: string;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  theme?: "light" | "dark";
}) {
  const heightClass =
    size === "lg" ? "h-14" : size === "sm" ? "h-9" : "h-11";

  const content = (
    <span className="inline-flex items-center gap-2.5 shrink-0 group select-none">
      <span
        className={`inline-flex items-center justify-center rounded-xl transition-transform group-hover:scale-[1.03] shrink-0 ${
          theme === "dark" ? "bg-white/95 px-2 py-1 shadow-sm" : ""
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/learn-ai-logo.png"
          alt="Learn AI — Học thông minh – Kiến tạo tương lai"
          className={`${heightClass} w-auto object-contain`}
        />
      </span>

      {subtitle ? (
        <span
          className={`text-xs font-medium whitespace-nowrap ${
            theme === "dark" ? "text-slate-300" : "text-slate-500"
          }`}
        >
          {subtitle}
        </span>
      ) : null}
    </span>
  );

  return (
    <Link href={href} className="inline-flex items-center shrink-0">
      {content}
    </Link>
  );
}
