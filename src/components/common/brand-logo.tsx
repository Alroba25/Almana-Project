import { cn } from '@/lib/utils';

type BrandLogoTheme = 'light' | 'dark' | 'white';
type BrandLogoVariant = 'horizontal' | 'arabic' | 'english' | 'symbol';

interface BrandLogoProps {
  theme?: BrandLogoTheme;
  variant?: BrandLogoVariant;
  subtitle?: string;
  collapsed?: boolean;
  compact?: boolean;
  className?: string;
}

const FLOWER_PATH_A =
  'M -55 -15 C -124 -51.5, -135 -170.5, -40 -211 C 34.5 -178.5, 41.5 -100.5, 15 -55 C 51.5 -124, 170.5 -135, 211 -40 C 178.5 34.5, 100.5 41.5, 55 15 C 124 51.5, 135 170.5, 40 211 C -34.5 178.5, -41.5 100.5, -15 55 C -51.5 124, -170.5 135, -211 40 C -178.5 -34.5, -100.5 -41.5, -55 -15 Z';

const FLOWER_PATH_B =
  'M 55 -15 C 124 -51.5, 135 -170.5, 40 -211 C -34.5 -178.5, -41.5 -100.5, -15 -55 C -51.5 -124, -170.5 -135, -211 -40 C -178.5 34.5, -100.5 41.5, -55 15 C -124 51.5, -135 170.5, -40 211 C 34.5 178.5, 41.5 100.5, 15 55 C 51.5 124, 170.5 135, 211 40 C 178.5 -34.5, 100.5 -41.5, 55 -15 Z';

export function AlmanaSymbol({
  className,
  color = '#08B3AB',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 480 480"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <g
        transform="translate(240 240)"
        fill="none"
        stroke={color}
        strokeWidth="22"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={FLOWER_PATH_A} />
        <path d={FLOWER_PATH_B} />
      </g>
    </svg>
  );
}

function ArabicWordmarkPaths({
  color,
  transform,
}: {
  color: string;
  transform: string;
}) {
  return (
    <g transform={transform}>
      <rect x="527.8" y="0" width="21.2" height="135.8" fill={color} />
      <path
        d="M 486 0 V 109.2 A 16 16 0 0 1 470 125.2 H 285.8 A 16 16 0 0 1 269.8 109.2 V 0"
        fill="none"
        stroke={color}
        strokeWidth="21.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M 344.5 125.2 V 79.3 A 33.5 33.5 0 0 1 411.5 79.3 V 125.2"
        fill="none"
        stroke={color}
        strokeWidth="21.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <circle cx="168" cy="13.8" r="13.8" fill={color} />
      <path
        d="M 216.4 40 V 109.2 A 16 16 0 0 1 200.4 125.2 H 35.1 A 24.5 24.5 0 0 0 35.1 174.2 H 59.5"
        fill="none"
        stroke={color}
        strokeWidth="21.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M 58.2 125.2 C 46.5 103, 37.5 87.5, 37.5 73.5 C 37.5 56.5, 53 45.8, 72.8 45.8 C 92.6 45.8, 108.1 56.5, 108.1 73.5 C 108.1 87.5, 99.1 103, 87.4 125.2"
        fill="none"
        stroke={color}
        strokeWidth="21.2"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </g>
  );
}

function EnglishWordmarkPaths({
  color,
  transform,
}: {
  color: string;
  transform: string;
}) {
  return (
    <g transform={transform}>
      <ellipse
        cx="43"
        cy="78.5"
        rx="32.4"
        ry="34.7"
        fill="none"
        stroke={color}
        strokeWidth="20.6"
      />
      <rect x="65.1" y="78.5" width="20.6" height="44" fill={color} />
      <rect x="103.3" y="0" width="20.6" height="122.5" fill={color} />
      <path
        d="M 150.6 122.5 V 68.9 A 25.3 25.3 0 0 1 201.2 68.9 V 122.5"
        fill="none"
        stroke={color}
        strokeWidth="20.6"
        strokeLinecap="butt"
      />
      <path
        d="M 201.2 68.9 A 25.3 25.3 0 0 1 251.8 68.9 V 122.5"
        fill="none"
        stroke={color}
        strokeWidth="20.6"
        strokeLinecap="butt"
      />
      <ellipse
        cx="317"
        cy="78.5"
        rx="32.4"
        ry="34.7"
        fill="none"
        stroke={color}
        strokeWidth="20.6"
      />
      <rect x="339.1" y="78.5" width="20.6" height="44" fill={color} />
      <path
        d="M 384.6 122.5 V 72.5 A 28.9 28.9 0 0 1 442.4 72.5 V 122.5"
        fill="none"
        stroke={color}
        strokeWidth="20.6"
        strokeLinecap="butt"
      />
      <ellipse
        cx="507"
        cy="78.5"
        rx="32.4"
        ry="34.7"
        fill="none"
        stroke={color}
        strokeWidth="20.6"
      />
      <rect x="529.1" y="78.5" width="20.6" height="44" fill={color} />
    </g>
  );
}

export function BrandLogo({
  theme = 'light',
  variant = 'horizontal',
  subtitle,
  collapsed = false,
  compact = false,
  className,
}: BrandLogoProps) {
  const isDarkSurface = theme === 'dark' || theme === 'white';
  const effectiveVariant: BrandLogoVariant = collapsed ? 'symbol' : variant;

  const textColor =
    theme === 'white'
      ? '#FFFFFF'
      : theme === 'dark'
        ? '#FFFFFF'
        : 'currentColor';
  const flowerColor =
    theme === 'white'
      ? '#FFFFFF'
      : theme === 'dark'
        ? '#14C9C0'
        : '#08B3AB';

  const lightWordmarkClass =
    theme === 'light' ? 'text-[#0F5466] dark:text-white' : undefined;

  if (effectiveVariant === 'symbol') {
    return (
      <div
        className={cn('inline-flex items-center select-none', className)}
        aria-label="Almana"
      >
        <AlmanaSymbol
          color={flowerColor}
          className={compact ? 'size-8' : 'size-9'}
        />
      </div>
    );
  }

  return (
    <div
      className={cn('inline-flex flex-col items-start select-none', className)}
    >
      <div dir="ltr" className={cn('inline-flex items-center', lightWordmarkClass)}>
        {effectiveVariant === 'horizontal' && (
          <svg
            viewBox="0 0 1120 476"
            fill="none"
            role="img"
            aria-label="Almana — المانع"
            className={cn(
              'w-auto shrink-0',
              compact ? 'h-9 sm:h-10' : 'h-10 sm:h-11'
            )}
          >
            <ArabicWordmarkPaths color={textColor} transform="translate(18 84)" />
            <EnglishWordmarkPaths color={textColor} transform="translate(18 269)" />
            <g
              transform="translate(875 238)"
              fill="none"
              stroke={flowerColor}
              strokeWidth="22"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <path d={FLOWER_PATH_A} />
              <path d={FLOWER_PATH_B} />
            </g>
          </svg>
        )}

        {effectiveVariant === 'arabic' && (
          <svg
            viewBox="0 0 960 340"
            fill="none"
            role="img"
            aria-label="المانع"
            className={cn('w-auto shrink-0', compact ? 'h-8' : 'h-9')}
          >
            <ArabicWordmarkPaths color={textColor} transform="translate(20 77)" />
            <g
              transform="translate(785 170) scale(0.7)"
              fill="none"
              stroke={flowerColor}
              strokeWidth="22"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <path d={FLOWER_PATH_A} />
              <path d={FLOWER_PATH_B} />
            </g>
          </svg>
        )}

        {effectiveVariant === 'english' && (
          <svg
            viewBox="0 0 880 260"
            fill="none"
            role="img"
            aria-label="almana"
            className={cn('w-auto shrink-0', compact ? 'h-7' : 'h-8')}
          >
            <EnglishWordmarkPaths color={textColor} transform="translate(20 68)" />
            <g
              transform="translate(745 130) scale(0.52)"
              fill="none"
              stroke={flowerColor}
              strokeWidth="22"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <path d={FLOWER_PATH_A} />
              <path d={FLOWER_PATH_B} />
            </g>
          </svg>
        )}
      </div>

      {subtitle && (
        <p
          className={cn(
            'mt-1 truncate text-[11px] font-medium tracking-wide',
            isDarkSurface ? 'text-[#9AD1D6]' : 'text-muted-foreground'
          )}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}
