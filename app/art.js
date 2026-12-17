import { Mic } from "lucide-react";
export function Wave({ active = false, history }) {
  return (
    <div className={active ? "wave listening" : "wave"} aria-hidden="true">
      <svg viewBox="0 0 430 140" width="100%">
        {Array.from({ length: 71 }, (_, i) => {
          const x = i * 6 + 5,
            d = Math.abs(x - 215);
          const h =
            3 +
            Math.pow(1 - d / 225, 1.2) *
              (24 +
                80 * Math.sin(i * 1.37) ** 2 +
                35 * Math.cos(i * 0.48) ** 4);
          const level =
            history?.at(-1 - Math.max(0, Math.abs(i - 35) - 6)) || 0;
          return (
            <rect
              key={i}
              style={
                history
                  ? { "--amplitude": (3 + level * (h - 3)) / h }
                  : undefined
              }
              x={x - 1.8}
              width="3.6"
              rx="2"
              y={70 - h / 2}
              height={h}
              fill="#10b19e"
              opacity={0.24 + 0.76 * (1 - d / 215)}
            />
          );
        })}
      </svg>
      <div>
        <Mic size={36} strokeWidth={2.2} />
      </div>
    </div>
  );
}
export function Paper() {
  return (
    <svg
      width="200"
      height="155"
      viewBox="0 0 200 155"
      fill="none"
      aria-hidden="true"
    >
      <ellipse cx="99" cy="137" rx="57" ry="5" fill="#e9eeeb" />
      <path
        d="M18 99q-13-21 7-19c21 4-17 32 35 27M143 68q46-9 36 15t-14-3q5-12 26 5"
        stroke="#94c2bc"
        strokeWidth="1.6"
        strokeDasharray="4 5"
        strokeLinecap="round"
      />
      <g transform="rotate(-10 100 80)">
        <rect
          x="57"
          y="27"
          width="83"
          height="106"
          rx="10"
          fill="#def6ef"
          stroke="#94cfc3"
          strokeWidth="2"
        />
      </g>
      <g
        transform="rotate(8 100 80)"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M74 19h50l21 21v79q0 10-10 10H74q-10 0-10-10V29q0-10 10-10Z"
          fill="white"
          stroke="#85b5ae"
          strokeWidth="2"
        />
        <path
          d="M124 20v14q0 7 7 7h13"
          stroke="#85b5ae"
          fill="#e1f4ef"
          strokeWidth="2"
        />
        <path d="M79 42h26" stroke="#26ac99" strokeWidth="5" />
        <path
          d="M79 56h49M79 65h37M95 86h32M95 103h23"
          stroke="#c7dbd7"
          strokeWidth="4"
        />
        <path
          d="m79 85 3 3 6-7m-9 21 3 3 6-7"
          stroke="#06a38d"
          strokeWidth="2.8"
        />
      </g>
      <path
        d="M47 27q2 13 13 15-11 2-13 15-2-13-13-15 11-2 13-15Z"
        fill="#ffc962"
        stroke="#e8a335"
        strokeLinejoin="round"
      />
      <path
        d="M157 93q2 10 11 12-9 2-11 12-2-10-11-12 9-2 11-12ZM158 13l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"
        fill="#25b9a4"
      />
    </svg>
  );
}
