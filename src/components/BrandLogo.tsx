interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 min-w-0">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="w-7 h-7 sm:w-[30px] sm:h-[30px] shrink-0"
      >
        <defs>
          <linearGradient id="lpe-grad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2563EB" />
            <stop offset="1" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="28" height="28" rx="7" fill="url(#lpe-grad)" />
        <path
          d="M9 11.5C9 10.6716 9.67157 10 10.5 10H15.5V22H10.5C9.67157 22 9 21.3284 9 20.5V11.5Z"
          stroke="white"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M23 11.5C23 10.6716 22.3284 10 21.5 10H16.5V22H21.5C22.3284 22 23 21.3284 23 20.5V11.5Z"
          stroke="white"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M12 14H14M12 17H14M18 14H20" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate max-w-[185px] sm:max-w-none">
        {compact ? 'LPE' : 'Learn & Practice Easily'}
      </span>
    </span>
  );
}
