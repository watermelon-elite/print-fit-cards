import { mm, type Stations } from './recipe'

// A true-proportion end view and an enlarged crop of its right edge.
// The crop always spans 1.25 mm so changing stations doesn't rescale the gap.
export function FitDetail({ station }: { station: Stations[number] }) {
  const { letter, hole, clearance, gap } = station
  const pin = hole - clearance
  const radius = (88 * pin) / hole
  const edge = 350 + gap * 0.2
  return (
    <svg
      className="fit-detail"
      viewBox="0 0 550 254"
      role="img"
      aria-label={`Station ${letter}. Centered pin Ø ${mm(pin)} mm in Ø ${mm(hole)} mm hole. Nominal radial gap ${mm(gap)} mm.`}
    >
      <defs>
        <pattern
          id="hatch"
          patternUnits="userSpaceOnUse"
          width="6"
          height="6"
          patternTransform="rotate(45)"
        >
          <path d="M0 0V6" stroke="#bfc9ce" strokeWidth="1.8" />
        </pattern>
        <pattern id="ruler" patternUnits="userSpaceOnUse" x="350" width="20" height="12">
          <path d="M.5 0V8 M10.5 0V4" stroke="#b4bfc9" />
        </pattern>
        <clipPath id="edge-detail">
          <rect x="276" y="60" width="250" height="119" rx="4" />
        </clipPath>
      </defs>
      <g transform="translate(124 126)">
        <circle r="107" fill="#dfe6e9" />
        <circle r="107" fill="url(#hatch)" />
        <circle r="88" fill="#11181e" />
        <circle r={radius} fill="#baf451" />
        <path d="M0 -115V115M-115 0H115" stroke="#374532" strokeDasharray="10 3 2 3" strokeWidth=".8" />
        <g fill="#1b2c0c" textAnchor="middle">
          <text y="-26" className="detail-title">
            PIN
          </text>
          <text y="-8" fontSize="15">
            Ø {mm(pin)}
          </text>
          <text y="26" fontSize="12">
            mm
          </text>
        </g>
        <rect
          x="69"
          y="-17"
          width="32"
          height="34"
          rx="2"
          fill="none"
          stroke="#1a252a"
          strokeWidth="2.5"
        />
        <rect x="69" y="-17" width="32" height="34" rx="2" fill="none" stroke="#fff" />
      </g>
      <path d="M225 109L276 60M225 143L276 179" fill="none" stroke="#aab7bc" strokeDasharray="4 4" />
      <text x="401" y="36" textAnchor="middle" className="detail-title">
        RADIAL GAP · {mm(gap)} mm
      </text>
      <g clipPath="url(#edge-detail)">
        <rect x="276" y="60" width="250" height="119" fill="#0e161d" />
        <rect x="276" y="60" width="74" height="119" fill="#baf451" />
        <rect x={edge} y="60" width={526 - edge} height="119" fill="#dfe6e9" />
        <rect x={edge} y="60" width={526 - edge} height="119" fill="url(#hatch)" />
        <g fill="#172423" textAnchor="middle" className="detail-title">
          <text x="312" y="105">
            PIN
          </text>
          <text x={(edge + 526) / 2} y="105">
            PLATE
          </text>
        </g>
        <path
          d={`M290 142H350l-9 -4v8l9 -4 M512 142H${edge}l9 -4v8l-9 -4`}
          fill="#1b252b"
          stroke="#1b252b"
        />
      </g>
      <rect x="276" y="182" width="250" height="12" fill="url(#ruler)" />
      <g textAnchor="middle" fontSize="11">
        <text x="350" y="205">
          0
        </text>
        <text x="450" y="205">
          0.50
        </text>
        <text x="517" y="205">
          mm
        </text>
        <text x="401" y="235" className="detail-note">
          Centered pin · nominal dimensions
        </text>
      </g>
    </svg>
  )
}
