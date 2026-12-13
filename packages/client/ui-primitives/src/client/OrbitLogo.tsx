import type { IconProps } from './icons/props.ts'

/** Native viewBox of {@link ORBIT_LOGO_PATH} (width and height in user units). */
export const ORBIT_LOGO_VIEWBOX = { width: 24, height: 24 }

/** The orbital ring path data, exported for consumers that compose their own svg (entrance effects, masks) around the same geometry. */
export const ORBIT_LOGO_PATH = 'M19.8 10.2A8 8 0 1 1 14.6 4.44L13.85 6.68A5.65 5.65 0 1 0 17.52 10.74ZM20.5 6.3A2.35 2.35 0 1 1 15.8 6.3A2.35 2.35 0 1 1 20.5 6.3Z'

/**
 * Render the Orbit logo.
 * @param props.size - width in px (default 24; height keeps the 24:24 ratio).
 * @param props.className - extra class for layout placement.
 * @returns the logo svg (aria-hidden; pair with the wordmark for accessibility).
 */
export function OrbitLogo({ size = 24, className }: IconProps) {
  return (
    <svg
      width={size}
      height={(size * ORBIT_LOGO_VIEWBOX.height) / ORBIT_LOGO_VIEWBOX.width}
      className={className}
      viewBox={`0 0 ${ORBIT_LOGO_VIEWBOX.width} ${ORBIT_LOGO_VIEWBOX.height}`}
      fill="none"
      aria-hidden="true"
    >
      <path d={ORBIT_LOGO_PATH} fill="currentColor" />
    </svg>
  )
}
