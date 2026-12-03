import React from "react";

// Monochrome Chrome icon matching Lucide's 1.75px stroke weight and visual balance.
export function ChromeNavIcon({ size = 17, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 8.4H20.79" />
      <path d="M8.88 13.8L4.48 6.19" />
      <path d="M15.12 13.8L10.72 21.41" />
    </svg>
  );
}

// Authentic monochrome pixel-art Clawd (Claude Code mascot) silhouette.
export function ClawdNavIcon({ size = 17, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-0.5 -3.5 17 17"
      fill="currentColor"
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
export function TailscaleNavIcon({ size = 17, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      <circle cx="6" cy="6" r="1.85" fillOpacity="0.3" />
      <circle cx="12" cy="6" r="1.85" fillOpacity="0.3" />
      <circle cx="18" cy="6" r="1.85" fillOpacity="0.3" />
      <circle cx="6" cy="12" r="1.85" />
      <circle cx="12" cy="12" r="1.85" />
      <circle cx="18" cy="12" r="1.85" />
      <circle cx="6" cy="18" r="1.85" fillOpacity="0.3" />
      <circle cx="12" cy="18" r="1.85" />
      <circle cx="18" cy="18" r="1.85" fillOpacity="0.3" />
    </svg>
  );
}
