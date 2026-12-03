import React from "react";
import { useTranslation } from "./interface-language.mjs";

export function AccountIconNumber({ number, y, size = 11.2 }) {
  const digits = String(number);
  const fontSize = digits.length === 1 ? size : digits.length === 2 ? Math.max(8.8, size - 2) : Math.max(7.5, size - 3);
  return (
    <text
      x="12"
      y={y}
      dominantBaseline="central"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
      fontFamily="var(--ui-font-family, system-ui, sans-serif)"
      fontSize={fontSize}
      fontWeight="700"
      {...(digits.length > 2 ? { textLength: 12.5, lengthAdjust: "spacingAndGlyphs" } : {})}
    >
      {digits}
    </text>
  );
}

// Minimal monochrome session icon: numbered conversation bubble when assigned
// to an account, or pixel-art Clawd silhouette when unnumbered.
export function AgentIcon({ accountNumber, size = 16 }) {
  const tr = useTranslation();
  const number = Number.isInteger(accountNumber) && accountNumber > 0 ? String(accountNumber) : "";
  const label = number ? tr("Agent · 账号 {0}", number) : "Agent";
  if (!number) {
    return (
      <svg
        className="agent-icon"
        width={size}
        height={size}
        viewBox="-0.5 -3.2 17 17"
        fill="currentColor"
        shapeRendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <path
          fillRule="evenodd"
          d="M2 0h12v4h2v2h-2v2H2V6H0V4h2z M4 2v2h1V2z M11 2v2h1V2z"
        />
        <path d="M3 8h1v2H3z M5 8h1v2H5z M10 8h1v2h-1z M12 8h1v2h-1z" />
      </svg>
    );
  }
  return (
    <svg
      className="agent-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={label}
    >
      <path d="M6.25 3.25h11.5A3.25 3.25 0 0 1 21 6.5v8.25A3.25 3.25 0 0 1 17.75 18h-5.8l-3.85 2.75a.45.45 0 0 1-.7-.37V18h-1.15A3.25 3.25 0 0 1 3 14.75V6.5a3.25 3.25 0 0 1 3.25-3.25Z" />
      <AccountIconNumber number={number} y={10.9} size={11.4} />
    </svg>
  );
}
