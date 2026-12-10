import { cn } from "@/lib/utils";

interface YukiBrandLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  subtitle?: string;
  className?: string;
  hideTextBelowXl?: boolean;
}

const SIZE_MAP = {
  sm: {
    box: "h-8 w-10 sm:h-9 sm:w-11 rounded-xl",
    title: "text-sm",
    sub: "text-[10px]",
  },
  md: {
    box: "h-11 w-14 sm:h-12 sm:w-14 rounded-xl",
    title: "text-base",
    sub: "text-xs",
  },
  lg: {
    box: "h-16 w-20 sm:h-20 sm:w-24 rounded-2xl",
    title: "text-xl sm:text-2xl",
    sub: "text-xs sm:text-sm",
  },
};

export function YukiBrandLogo({
  size = "sm",
  showText = true,
  subtitle = "Gestão Inteligente",
  className,
  hideTextBelowXl = false,
}: YukiBrandLogoProps) {
  const s = SIZE_MAP[size];
  const logoSrc = `${import.meta.env.BASE_URL}yuki-tecnologia-logo.jpeg`;

  return (
    <div className={cn("flex items-center gap-2.5 shrink-0", className)}>
      <div
        className={cn(
          "bg-[#05020a] border border-purple-500/45 shadow-md shadow-purple-600/25 overflow-hidden flex items-center justify-center shrink-0 p-0.5",
          s.box,
        )}
      >
        <img
          src={logoSrc}
          alt="Yuki Tecnologia"
          className="w-full h-full object-contain"
        />
      </div>
      {showText && (
        <div className={cn("leading-tight", hideTextBelowXl && "hidden xl:block")}>
          <span className={cn("font-display font-bold text-white tracking-tight block", s.title)}>
            Yuki <span className="text-purple-400">Tecnologia</span>
          </span>
          {subtitle && (
            <span className={cn("text-purple-200/70 block", s.sub)}>
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
