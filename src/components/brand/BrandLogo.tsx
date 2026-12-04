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
  const boxSize =
    size === "lg"
      ? "w-11 h-11 rounded-2xl"
      : size === "sm"
        ? "w-8 h-8 rounded-xl"
        : "w-10 h-10 rounded-2xl";

  const svgSize =
    size === "lg" ? "w-7 h-7" : size === "sm" ? "w-5 h-5" : "w-6 h-6";

  const textSize =
    size === "lg"
      ? "text-2xl"
      : size === "sm"
        ? "text-base"
        : "text-lg";

  const content = (
    <span className="inline-flex items-center gap-2.5 shrink-0 group select-none">
      {/* Standout Multi-Gradient Emblem */}
      <span
        className={`relative ${boxSize} bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-500/25 ring-1 ring-white/25 group-hover:scale-[1.03] group-hover:shadow-lg group-hover:shadow-indigo-500/35 transition-all shrink-0`}
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={svgSize}
          aria-hidden="true"
        >
          <path
            d="M12 22.5C12 20.015 14.015 18 16.5 18H25.2C28.55 18 31.32 19.95 32 22.75C32.68 19.95 35.45 18 38.8 18H47.5C49.985 18 52 20.015 52 22.5V43.5C52 45.433 50.433 47 48.5 47H38.2C35.45 47 33.15 48.35 32 50.4C30.85 48.35 28.55 47 25.8 47H15.5C13.567 47 12 45.433 12 43.5V22.5Z"
            stroke="white"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M32 23V49.5"
            stroke="white"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M48 7L50.4 13.6L57 16L50.4 18.4L48 25L45.6 18.4L39 16L45.6 13.6L48 7Z"
            fill="#FDE047"
          />
        </svg>
      </span>

      {/* Crisp Non-Wrapping Wordmark */}
      <span className="flex flex-col leading-none whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            className={`font-extrabold tracking-tight ${textSize} ${
              theme === "dark" ? "text-white" : "text-slate-900"
            }`}
          >
            Learn
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md font-black tracking-wide ${
              size === "lg" ? "text-sm" : "text-xs"
            } bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 text-white shadow-2xs`}
          >
            AI
          </span>
        </span>

        {subtitle ? (
          <span
            className={`mt-1 text-[11px] font-medium whitespace-nowrap ${
              theme === "dark" ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );

  return (
    <Link href={href} className="inline-flex items-center shrink-0">
      {content}
    </Link>
  );
}
