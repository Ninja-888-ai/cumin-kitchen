import type { SVGProps } from "react"

const SEED =
  "M256 448C120 372 52 262 84 164C96 122 124 84 158 58C214 84 250 130 258 190C264 260 264 340 256 448Z"
const RIDGES =
  "M128 186C124 262 168 332 222 386M168 130C166 222 194 308 233 378M206 150C222 222 236 296 242 364"
const STALK = "M158 62C158 46 150 34 138 28"
const LINE = {
  fill: "none",
  strokeWidth: 13,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const

/** Cumin's mark: two ridged cumin seeds that lean together into a heart.
 *  Two-tone by design (tokens `logo` and `logo-tint`); the ridges show the
 *  panel behind it. The icons in `public/` use the same drawing. */
export function CuminMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="36 14 440 440" {...props}>
      <g transform="rotate(4 256 256)">
        <g transform="translate(512 0) scale(-1 1)">
          <path d={SEED} className="fill-logo-tint" />
          <path d={RIDGES} className="stroke-panel" {...LINE} />
          <path d={STALK} className="stroke-logo-tint" {...LINE} />
        </g>
        <path d={SEED} className="fill-logo" />
        <path d={RIDGES} className="stroke-panel" {...LINE} />
        <path d={STALK} className="stroke-logo" {...LINE} />
      </g>
    </svg>
  )
}
