/* The React side of shell.css. The same file in life_in_weeks_app and
   yield_curve_heatmap_app: change it in both. */
import { useEffect } from "react";

const Icon = ({ children, size = 18, ...rest }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    {children}
  </svg>
);

export const EyeIcon = (props) => (
  <Icon {...props}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></Icon>
);
export const EyeOffIcon = (props) => (
  <Icon {...props}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><path d="M1 1l22 22" /></Icon>
);
export const SunIcon = (props) => (
  <Icon {...props}><circle cx="12" cy="12" r="5" /><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></Icon>
);
export const MoonIcon = (props) => (
  <Icon {...props}><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></Icon>
);
export const DownloadIcon = (props) => (
  <Icon {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></Icon>
);
export const PlusIcon = (props) => (
  <Icon {...props}><path d="M12 5v14M5 12h14" /></Icon>
);
export const CupIcon = (props) => (
  <Icon {...props}><path d="M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8zM6 1v3M10 1v3M14 1v3" /></Icon>
);
const HeartIcon = (props) => (
  <Icon fill="currentColor" stroke="none" {...props}><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></Icon>
);
const GitHubIcon = (props) => (
  <Icon fill="currentColor" stroke="none" {...props}><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></Icon>
);

/** The bar at the top of every site: name left, app in the middle, source right. */
export function Nav({ title, siteUrl, repoUrl, children }) {
  return (
    <header className="nav glass">
      <a className="brand" href={siteUrl} target="_blank" rel="noopener noreferrer">
        <svg viewBox="-16 -16 528.05 528.05" fill="currentColor" aria-hidden="true">
          <circle cx="248.02" cy="248.02" r="240.02" fill="none" stroke="currentColor" strokeWidth="24" />
          <path d="M414.8 247.47L410.09 270.25 367.27 271.43 339.39 386.13 294.21 385.74 323.68 270.65 258.47 270.65 264.75 247.87 329.57 247.08 365.31 110 410.09 109.6 373.95 247.47z" />
          <path d="M196.7,262s-16-1-41.88.54c-55.68,3.24-70.22,41-71,63.83-2.4,69.53,84,63.73,109.2-14.34,11.07-34.27,45.19-175.44,46.2-177-36.09-.3-112.1-.45-112.1-.45s2.66-10.16,6.49-23.61l155.25-.25c-.2,1.05-25,106.7-47.43,183.68C215,385.08,146.67,399.39,125,398.4c-34.13-1.54-62.45-27.88-62.45-72.27C62.51,290,92.36,245.7,155.6,246l44.88-.2Z" transform="translate(-1.71 -1.87)" />
        </svg>
        <span>Julian Hilgemann</span>
      </a>
      <h1 className="nav-title">{title}</h1>
      <div className="nav-end">
        {children}
        <a className="icon-btn" href={repoUrl} target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub" title="Source on GitHub">
          <GitHubIcon />
        </a>
      </div>
    </header>
  );
}

/** One titled block of the control panel. */
export function Group({ title, children, className = "" }) {
  return (
    <section className={`group ${className}`}>
      {title && <h2 className="group-title">{title}</h2>}
      {children}
    </section>
  );
}

/** One of a few. `options` is [[value, label], ...]. */
export function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, disabled, children }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
      <span>{children}</span>
      <span className="switch-track" aria-hidden="true" />
    </button>
  );
}

export function Credit({ siteUrl }) {
  return (
    <footer className="credit">
      <p>Made with <HeartIcon className="heart" role="img" aria-hidden="false" aria-label="love" /> and <CupIcon role="img" aria-hidden="false" aria-label="coffee" /> by Julian Hilgemann</p>
      <a className="text-link" href={siteUrl} target="_blank" rel="noopener noreferrer">julianhilgemann.com</a>
    </footer>
  );
}

/** Closes on Escape and on a click beside it. */
export function Dialog({ title, copy, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="dialog-scrim" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" onClick={(e) => e.stopPropagation()}>
        <h2 className="dialog-title" id="dialog-title">{title}</h2>
        <p className="dialog-copy">{copy}</p>
        <div className="dialog-actions">{children}</div>
      </div>
    </div>
  );
}
