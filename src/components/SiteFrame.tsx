import Link from "next/link";
import { site } from "@/content/site";

export function Arrow({ direction = "up-right" }: { direction?: "down" | "up" | "up-right" | "right" | "left" }) {
  return (
    <svg viewBox="0 0 24 24" className={`arrow ${direction}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  );
}

export function Header({ home = false }: { home?: boolean }) {
  return (
    <header className="masthead">
      <nav aria-label="Main">
        <Link href="/#garden" prefetch={false} aria-current={home ? "page" : undefined}>Garden</Link>
        <Link href="/#projects" prefetch={false} aria-current={!home ? "page" : undefined}>Projects</Link>
        <a href={site.github} target="_blank" rel="noreferrer">GitHub <Arrow /></a>
      </nav>
    </header>
  );
}

export function Footer({ home = false }: { home?: boolean }) {
  return (
    <footer className="site-frame">
      <a href={site.github} target="_blank" rel="noreferrer" className="nav-link">
        github.com/Stephen316 <Arrow />
      </a>
      <Link href="/#garden" prefetch={false} className="nav-link">Back to garden <Arrow direction="up" /></Link>
      {home && <small className="basis-full text-center">Sorry ladies, I have a girlfriend</small>}
    </footer>
  );
}
