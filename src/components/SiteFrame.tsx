import Link from "next/link";
import { site } from "@/content/site";

export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  );
}

export function Header({ home = false }: { home?: boolean }) {
  return (
    <header className="flex h-[var(--header-height)] shrink-0 items-center justify-between font-medium">
      {home ? <span>{site.name}</span> : <Link className="nav-link" href="/">{site.name}</Link>}
      <a href={site.github} target="_blank" rel="noreferrer" className="nav-link text-sm">
        GitHub <Arrow className="size-4 -rotate-45" />
      </a>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="flex items-center py-6 text-sm font-medium text-foam">
      <a href={site.github} target="_blank" rel="noreferrer" className="nav-link">
        github.com/Stephen316 <Arrow className="size-4 -rotate-45" />
      </a>
    </footer>
  );
}
