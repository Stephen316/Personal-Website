import Link from "next/link";
import { site } from "@/content/site";

export function Arrow({ direction = "up-right" }: { direction?: "down" | "up" | "up-right" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" className={`arrow ${direction}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  );
}

export function Header({ home = false }: { home?: boolean }) {
  return (
    <header className="masthead">
      <Link href="/#garden" className="symbol" aria-label={`${site.name} home`}>
        <svg viewBox="0 0 50 50" aria-hidden="true" fill="none">
          <circle cx="25" cy="25" r="22.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="30" cy="15.7" r="6.2" fill="#b3432a" />
          <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M3 23q8-10 21 0t22 0M3 28q8-10 21 0t22 0M5 32q7-8 19 1t20 0M8 37q6-6 16 1t16 1M13 42q4-3 11 1t10 2" />
          </g>
        </svg>
      </Link>
      <nav aria-label="Main">
        <Link href="/#garden" aria-current={home ? "page" : undefined}>Garden</Link>
        <Link href="/#projects" aria-current={!home ? "page" : undefined}>Projects</Link>
        <a href={site.github} target="_blank" rel="noreferrer">GitHub <Arrow /></a>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-frame">
      <a href={site.github} target="_blank" rel="noreferrer" className="nav-link">
        github.com/Stephen316 <Arrow />
      </a>
      <Link href="/#garden" className="nav-link">Back to garden <Arrow direction="up" /></Link>
    </footer>
  );
}
