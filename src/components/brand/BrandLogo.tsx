import Link from "next/link";

export function BrandLogo({
  href = "/gioi-thieu",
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
    size === "lg" ? "h-16" : size === "sm" ? "h-10" : "h-12";

  const content = (
    <span className="inline-flex items-center gap-2.5 shrink-0 group select-none">
      <span
        className={`relative inline-flex items-center justify-center rounded-2xl transition-all duration-300 ease-out group-hover:scale-110 shrink-0 ${
          theme === "dark"
            ? "bg-white/95 px-2.5 py-1 shadow-md shadow-indigo-500/20 ring-2 ring-indigo-300/40 group-hover:shadow-lg group-hover:shadow-indigo-400/35"
            : "bg-white/90 px-2 py-0.5 shadow-sm shadow-indigo-500/10 ring-1 ring-indigo-200/70 group-hover:shadow-md group-hover:shadow-indigo-500/25 group-hover:ring-indigo-300"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/learn-ai-logo.png"
          alt="Learn AI — Học thông minh – Kiến tạo tương lai"
          className={`${heightClass} w-auto object-contain drop-shadow-xs transition-transform duration-300 ease-out`}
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
