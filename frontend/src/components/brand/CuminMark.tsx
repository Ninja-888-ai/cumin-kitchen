import type { SVGProps } from "react"

/** Cumin's mark: one ridged cumin seed, drawn on Lucide's 24 px grid with
 *  the same 1.5 px stroke so it sits with the nav icons. */
export function CuminMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <g transform="rotate(38 12 12)">
        <path d="M12 2.5C16.2 6.5 16.2 16 12 21.5C7.8 16 7.8 6.5 12 2.5Z" />
        <path d="M12 5.5V18.5" />
        <path d="M9.9 8.5C9.4 11 9.4 13.5 9.9 16" />
        <path d="M14.1 8.5C14.6 11 14.6 13.5 14.1 16" />
        <path d="M12 2.5L12.6 1" />
      </g>
    </svg>
  )
}
