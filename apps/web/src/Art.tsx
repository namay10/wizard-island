import React, { useId } from "react";
const colors = [
  "#50e5de",
  "#bc90ff",
  "#ffc672",
  "#77d39b",
  "#ef8bbd",
  "#ff7d5d",
];
export function Wizard({ i }: { i: number }) {
  const id = useId(),
    h = colors[i],
    reverse = [1, 3, 4].includes(i);
  return (
    <svg viewBox="0 0 64 68" className="wizard" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".7" y2=".95">
          <stop stopColor={h} />
          <stop offset=".33" stopColor={h} />
          <stop offset="1" stopColor="#16243e" />
        </linearGradient>
      </defs>
      <g
        transform={reverse ? "translate(64 0) scale(-1 1)" : ""}
        stroke="#091426"
        strokeWidth="1.6"
        strokeLinejoin="round"
      >
        <path
          fill={"url(#" + id + ")"}
          d="M9 62Q10 46 26 40L40 40Q57 50 56 62Q34 69 9 62Z"
        />
        <path fill="#122037" d="m23 45 9 15 10-15-10 5z" />
        <path fill="#ffe0a1" d="m29 51 3-4 4 4-4 6z" />
        <path fill="#060f24" d="M15 34Q15 54 34 49Q50 48 49 32Z" />
        {i % 3 === 1 && (
          <path
            fill="#ebf4fb"
            d="M16 37 Q12 50 24 59L20 47L28 54L23 38M43 37Q52 47 41 55L44 47L38 53Z"
          />
        )}
        {i % 3 === 2 && (
          <path
            fill="#e1dddf"
            d="M17 41Q16 54 22 54L21 50L32 64L43 50L42 54Q53 47 47 40Q41 47 32 43Q22 47 17 41Z"
          />
        )}
        <g fill="#fff2aa" stroke="none">
          <ellipse cx="27" cy="40" rx="2" ry="3.3" />
          <ellipse cx="39" cy="40" rx="2" ry="3.3" />
        </g>
        <path
          fill={"url(#" + id + ")"}
          d="M3 34Q6 30 15 27Q20 6 47 3L40 15L48 26Q57 28 62 33Q42 39 3 34Z"
        />
        <path fill="#202b47" d="M16 23Q29 28 46 22L49 28Q35 34 14 28Z" />
        <path
          d="M8 33 Q33 29 57 33M22 20Q30 9 40 7"
          stroke="#fff1bd"
          fill="none"
          strokeWidth="1.2"
        />
        <path d="m31 27 5-6 4 6-5 6z" fill="#ffdc91" />
        <path
          fill="#fff8c6"
          stroke="none"
          d="m30 13 1 3 3 1-3 1-1 4-1-4-3-1 3-1Z"
        />
      </g>
    </svg>
  );
}
export function Sigil() {
  return (
    <svg
      className="sigil"
      viewBox="0 0 60 60"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.3"
      fill="none"
    >
      <circle cx="30" cy="30" r="17" strokeDasharray="1 4" />
      <path d="M30 4 35 24 50 30 35 36 30 56 25 36 10 30 25 24Z" />
      <path d="m30 16 4 14-4 14-4-14Z" fill="currentColor" stroke="none" />
      <path d="M16 16 21 21M44 16 39 21M16 44 21 39M44 44 39 39" />
    </svg>
  );
}
