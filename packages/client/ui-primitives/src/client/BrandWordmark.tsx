import { ORBIT_LOGO_PATH } from './OrbitLogo.tsx'
import type { IconProps } from './icons/props.ts'

/** Display options for the official brand wordmark. */
export interface BrandWordmarkProps extends IconProps {
  /** Whether to include the leading orbital mark; defaults to true. */
  includeMark?: boolean | undefined
}

/**
 * Render the full brand wordmark.
 * @param props.size - height in px (default 24; width follows the selected artwork).
 * @param props.className - extra class for layout placement.
 * @param props.includeMark - whether to include the leading orbital mark.
 * @returns the wordmark svg (aria-hidden decorative brand art).
 */
export function BrandWordmark({ size = 24, className, includeMark = true }: BrandWordmarkProps) {
  const width = includeMark ? 84 : 58
  return (
    <svg
      width={(size * width) / 24}
      height={size}
      className={className}
      viewBox={includeMark ? '0 0 84 24' : '26 0 58 24'}
      fill="none"
      aria-hidden="true"
    >
      {includeMark && <path d={ORBIT_LOGO_PATH} fill="currentColor" />}
      <path fillRule="evenodd" d="M36 4a8 8 0 1 0 .01 0Zm0 3a5 5 0 1 1-.01 0ZM46 8h3v1.8Q50 7.7 53 8v3Q49 10.8 49 14v6h-3ZM54.5 4h3v5.2a5.9 5.9 0 1 1 0 9.6V20h-3ZM61 10.8a3.2 3.2 0 1 0 .01 0ZM69.3 8h3v12h-3ZM70.8 3a1.8 1.8 0 1 0 .01 0ZM76 5h3v3h3v2.7h-3v5.1q0 1.9 3 1.3V20q-6 1-6-4v-5.3h-1.8V8H76Z" fill="currentColor" />
    </svg>
  )
}
