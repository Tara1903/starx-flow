import React from 'react';

interface StarXBrandMarkProps {
  size?: number;
  variant?: 'color' | 'mono' | 'light';
  className?: string;
}

/**
 * Refined StarX Mark v2.
 * Automatically switches to an optically widened grid at <= 24px so small
 * favicon and dock badges stay legible without hairline collapse.
 */
export function StarXBrandMark({
  size = 28,
  variant = 'color',
  className = '',
}: StarXBrandMarkProps) {
  if (size <= 24) {
    const fill =
      variant === 'mono' ? 'currentColor' : variant === 'light' ? '#147D5B' : '#34D399';
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path
          fill={fill}
          fillRule="evenodd"
          d="M12 1.2 15.2 8.8 22.8 12 15.2 15.2 12 22.8 8.8 15.2 1.2 12 8.8 8.8Z M12 9.6 14.4 12 12 14.4 9.6 12Z"
        />
      </svg>
    );
  }

  if (variant === 'mono') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M256 28 294 218 468 256 294 294 256 484 218 294 44 256 218 218Z M256 200 270 242 312 256 270 270 256 312 242 270 200 256 242 242Z"
        />
      </svg>
    );
  }

  const clipId = variant === 'light' ? 'sx-mark-v2-light' : 'sx-mark-v2-color';
  const c1 = variant === 'light' ? '#19B583' : '#34D399';
  const c2 = variant === 'light' ? '#147D5B' : '#19B583';
  const c3 = variant === 'light' ? '#0D4729' : '#147D5B';
  const c4 = variant === 'light' ? '#20C58E' : '#20C58E';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <path
            fillRule="evenodd"
            d="M256 28 294 218 468 256 294 294 256 484 218 294 44 256 218 218Z M256 200 270 242 312 256 270 270 256 312 242 270 200 256 242 242Z"
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path fill={c1} d="M256 28 256 256 44 256 218 218Z" />
        <path fill={c2} d="M256 28 294 218 468 256 256 256Z" />
        <path fill={c3} d="M468 256 294 294 256 484 256 256Z" />
        <path fill={c4} d="M256 484 218 294 44 256 256 256Z" />
      </g>
      <path
        stroke="#A5E8CF"
        strokeOpacity={variant === 'light' ? '0.28' : '0.45'}
        strokeWidth="2"
        d="M256 28 294 218 468 256 294 294 256 484 218 294 44 256 218 218Z"
      />
    </svg>
  );
}
