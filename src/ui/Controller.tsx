export function Controller() {
  return (
    <svg className="controller" viewBox="0 0 430 220" aria-hidden="true">
      <defs>
        <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#59bace" opacity=".35" />
        </pattern>
        <linearGradient id="face" x2="0" y2="1">
          <stop stopColor="#28506a" />
          <stop offset="1" stopColor="#102335" />
        </linearGradient>
      </defs>
      <rect width="430" height="220" fill="url(#dots)" />
      <g stroke="#29d3ec" fill="none" opacity=".65">
        {Array.from({ length: 4 }, (_, i) => (
          <path
            key={i}
            d={`M${18 + i * 24} 220v-34l95 -54h159l105 -61v-40l60 -34`}
            transform={`translate(0 ${i * 13})`}
          />
        ))}
        <path d="M25 92h50l86 50h110l72 42h100M60 75h46l80 46" />
        <circle cx="25" cy="92" r="3" />
        <circle cx="60" cy="75" r="3" />
      </g>
      <g
        transform="translate(95 101) skewY(-15)"
        stroke="#76c5de"
        strokeWidth=".8"
      >
        {[0, 94, 126, 158, 190].map((x) => {
          const w = x ? 30 : 92;
          return (
            <g key={x} transform={`translate(${x} 0)`}>
              <path d={`M0 0l44 -22h${w}l-44 22Z`} fill="#35657b" />
              <path d={`M${w} 0l44 -22v104l-44 22Z`} fill="#0b2132" />
              <rect width={w} height="104" rx="2" fill="url(#face)" />
              <rect y="20" width={w} height="65" fill="#0b1c2a" />
              <path d={`M1 22h${w - 2}`} stroke="#25d7dc" strokeWidth="3" />
              {Array.from({ length: 6 }, (_, i) => (
                <g key={i}>
                  <path
                    d={`M${5 + i * 4} -3l30 -15M${w + 6 + i * 6} ${79 - i * 3}v-35`}
                    stroke="#071924"
                    strokeWidth="2"
                  />
                  <rect
                    x="6"
                    y={31 + i * 8}
                    width="4"
                    height="3"
                    stroke="none"
                    fill={i % 3 === 0 ? "#64ffbf" : "#467080"}
                  />
                  <path d={`M14 ${33 + i * 8}h9`} stroke="#467080" />
                </g>
              ))}
              {!x && (
                <>
                  <text
                    x="7"
                    y="14"
                    fill="#befaff"
                    stroke="none"
                    fontSize="9"
                    fontWeight="bold"
                  >
                    PLC
                  </text>
                  <rect
                    x="34"
                    y="31"
                    width="48"
                    height="41"
                    rx="2"
                    fill="#1a394f"
                  />
                  <path
                    d="M40 60h8V44h12v16h8V44h9"
                    fill="none"
                    stroke="#52efe4"
                    strokeWidth="2"
                  />
                </>
              )}
              <path
                d={`M4 94h${w - 8}`}
                stroke="#081621"
                strokeWidth="6"
                strokeDasharray="3 2"
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
