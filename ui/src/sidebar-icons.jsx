import React from "react";
import { AccountIconNumber } from "./agent-icon";

// Monochrome Chrome icon matching Lucide's 1.7px stroke weight and visual balance.
export function ChromeNavIcon({ size = 16, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="4" />
      <path d="M21.17 8H12" />
      <path d="M3.95 6.06 8.54 14" />
      <path d="M10.88 21.94 15.46 14" />
    </svg>
  );
}

// Authentic monochrome pixel-art Clawd (Claude Code mascot) silhouette.
export function ClawdNavIcon({ size = 16, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-0.5 -3.2 17 17"
      fill="currentColor"
      fillOpacity="0.92"
      shapeRendering="crispEdges"
      aria-hidden="true"
      {...props}
    >
      <path
        fillRule="evenodd"
        d="M2 0h12v4h2v2h-2v2H2V6H0V4h2z M4 2v2h1V2z M11 2v2h1V2z"
      />
      <path d="M3 8h1v2H3z M5 8h1v2H5z M10 8h1v2h-1z M12 8h1v2h-1z" />
    </svg>
  );
}

// Minimal monochrome Tailscale 3x3 dot grid mark.
export function TailscaleNavIcon({ size = 16, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      <circle cx="6" cy="6" r="1.8" fillOpacity="0.3" />
      <circle cx="12" cy="6" r="1.8" fillOpacity="0.3" />
      <circle cx="18" cy="6" r="1.8" fillOpacity="0.3" />
      <circle cx="6" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="18" cy="12" r="1.8" />
      <circle cx="6" cy="18" r="1.8" fillOpacity="0.3" />
      <circle cx="12" cy="18" r="1.8" />
      <circle cx="18" cy="18" r="1.8" fillOpacity="0.3" />
    </svg>
  );
}

// Crisp monochrome display icon with an optically centered account number.
export function DesktopAccountIcon({ number, size = 16, ...props }) {
  const showNumber = Number.isInteger(number) && number > 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="2.25" y="3.25" width="19.5" height="14" rx="2.75" />
      <path d="M8.5 20.75h7M12 17.25v3.5" />
      {showNumber && <AccountIconNumber number={number} y={10.5} size={11.2} />}
    </svg>
  );
}
