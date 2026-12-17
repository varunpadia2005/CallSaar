function Reel({ x }) {
  return (
    <g transform={"translate(" + x + " 218)"}>
      <circle r="46" fill="#051a26" stroke="#234753" strokeWidth="3" />
      <g className="spin">
        <circle r="28" fill="#ffedd2" stroke="#071e25" strokeWidth="3" />
        <circle r="19" fill="#092333" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <rect
            key={a}
            transform={"rotate(" + a + ")"}
            x="-3.8"
            y="-23"
            width="7.6"
            height="11"
            rx="1.5"
            fill="#ffedd2"
          />
        ))}
      </g>
    </g>
  );
}
function Star({ x, y, r, color }) {
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + r + ")"}>
      <path
        className="twinkle"
        fill={color}
        d="M0-24Q2-2 20 0 2 2 0 24-2 2-20 0-2-2 0-24"
      />
    </g>
  );
}
export default function Studio() {
  return (
    <svg className="tape" viewBox="0 0 720 475" aria-hidden="true">
      <defs>
        <linearGradient id="shell" x2=".75" y2="1">
          <stop stopColor="#65f9d6" />
          <stop offset=".5" stopColor="#20c5b1" />
          <stop offset="1" stopColor="#00827f" />
        </linearGradient>
        <linearGradient id="paper" x2="0" y2="1">
          <stop stopColor="#fff7d7" />
          <stop offset="1" stopColor="#ffdfb2" />
        </linearGradient>
        <pattern id="rib" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 0H5" stroke="#022c39" strokeWidth="2" />
        </pattern>
      </defs>
      <g fill="none" stroke="#58ffe2" strokeOpacity=".26">
        {[165, 205, 245].map((r) => (
          <circle key={r} cx="360" cy="227" r={r} />
        ))}
        <ellipse
          cx="360"
          cy="227"
          rx="345"
          ry="110"
          transform="rotate(-24 360 227)"
          strokeDasharray="4 7"
        />
      </g>
      <g className="sound">
        {Array.from({ length: 67 }, (_, i) => (
          <rect
            key={i}
            x={i * 11 - 6}
            y={224 - ((i * 73) % 65)}
            width="5"
            height={6 + 2 * ((i * 73) % 65)}
            rx="3"
            style={{ animationDelay: -i * 0.17 + "s" }}
          />
        ))}
      </g>
      <Star x={117} y={122} r={1.1} color="#ffc463" />
      <Star x={157} y={99} r={0.46} color="#fffddd" />
      <Star x={588} y={338} r={1.45} color="#ff947c" />
      <Star x={615} y={298} r={0.55} color="#fffddd" />
      <Star x={534} y={52} r={0.65} color="#8ffbe4" />
      <Star x={90} y={327} r={0.55} color="#5be7d4" />
      <g className="bob">
        <g
          transform="rotate(-11 360 227)"
          stroke="#061f2b"
          strokeWidth="4"
          strokeLinejoin="round"
        >
          <rect
            x="165"
            y="105"
            width="399"
            height="261"
            rx="22"
            fill="#044f59"
          />
          <rect
            x="161"
            y="94"
            width="399"
            height="261"
            rx="22"
            fill="url(#shell)"
          />
          <rect
            x="167"
            y="100"
            width="387"
            height="248"
            rx="17"
            stroke="#c8ffdd"
            strokeOpacity=".48"
            strokeWidth="2"
            fill="none"
          />
          <rect
            x="182"
            y="111"
            width="357"
            height="179"
            rx="13"
            fill="url(#paper)"
          />
          <g stroke="none">
            <path d="M184 179h353v28H184Z" fill="#ffbb45" />
            <path d="M184 207h353v26H184Z" fill="#ff7856" />
            <path d="M184 233h353v27H184Z" fill="#e44b45" />
            <rect
              x="198"
              y="125"
              width="37"
              height="37"
              rx="6"
              fill="#0e3342"
            />
            <text x="207" y="153" fontSize="26" fontWeight="800" fill="#fff5cf">
              A
            </text>
            <text
              x="253"
              y="154"
              fontFamily="Manrope Variable"
              fontWeight="800"
              letterSpacing="-1"
              fontSize="27"
              fill="#092a35"
            >
              CallSaar
            </text>
            <text x="475" y="149" fontSize="15" fontWeight="800" fill="#153741">
              C–90
            </text>
          </g>
          <path d="M246 163h273" stroke="#1e4951" strokeWidth="1.5" />
          <rect
            x="218"
            y="168"
            width="285"
            height="100"
            rx="49"
            fill="#123945"
          />
          <rect x="315" y="197" width="90" height="42" rx="8" fill="#089f9a" />
          <path
            d="M339 219h42m-35-8v16m14-16v16m14-16v16"
            stroke="#94f2ce"
            strokeWidth="2"
          />
          <Reel x={271} />
          <Reel x={449} />
          <path d="M226 355l15-48h237l15 48Z" fill="#0d8f8f" />
          <path d="M230 352l13-42h233l14 42Z" fill="url(#rib)" stroke="none" />
          {[257, 303, 417, 463].map((x) => (
            <circle
              key={x}
              cx={x}
              cy="333"
              r="9"
              fill="#0a2437"
              stroke="#4fd9bb"
              strokeWidth="2"
            />
          ))}
          {[179, 542].map((x) =>
            [112, 335].map((y) => (
              <g
                key={x + y}
                transform={"translate(" + x + " " + y + ")"}
                strokeWidth="2"
              >
                <circle r="6" fill="#f9eec6" />
                <path d="M-3-3l6 6m-6 0 6-6" />
              </g>
            )),
          )}
        </g>
      </g>
    </svg>
  );
}
