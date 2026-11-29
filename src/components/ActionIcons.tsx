/** Small line icons for the feedback buttons. Sized by the .btn-icon class; colour follows the text. */
function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      className="btn-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function RegenerateIcon() {
  return (
    <Icon>
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </Icon>
  );
}

/** Two overlapping rounded squares: the front one whole, the back one peeking out top-left. */
export function CopyIcon() {
  return (
    <Icon>
      <rect x="8" y="8" width="14" height="14" rx="3" />
      <path d="M4 16c-1.1 0-2-.9-2-2V5c0-1.7 1.3-3 3-3h9c1.1 0 2 .9 2 2" />
    </Icon>
  );
}

export function CheckIcon() {
  return (
    <Icon>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  );
}

/** Filled dark-teal circle with a white question mark (for "Learn how this works"). */
export function HelpIcon() {
  return (
    <svg className="help-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="12" className="help-icon-circle" />
      <path
        d="M9.2 9.3a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.4-2.8 4.2"
        fill="none"
        className="help-icon-mark"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="18" r="1.35" className="help-icon-dot" />
    </svg>
  );
}

/** A filled rounded square with three rising bars cut out of it: the analytics dashboard. */
export function DashboardIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M5 0h14a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5a5 5 0 0 1 5-5z
           M5.5 13.5a1.5 1.5 0 0 1 3 0V18h-3z
           M10.5 9.5a1.5 1.5 0 0 1 3 0V18h-3z
           M15.5 6.5a1.5 1.5 0 0 1 3 0V18h-3z"
      />
    </svg>
  );
}
