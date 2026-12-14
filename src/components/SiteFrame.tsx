import Link from "next/link";
import { site } from "@/content/site";

export function Header({ home = false }: { home?: boolean }) {
  return (
    <header className="relative -top-[7px] flex h-16 shrink-0 items-center justify-between">
      {home ? <span className="font-medium">{site.name}</span> : <Link className="nav-link font-medium" href="/">{site.name}</Link>}
      <a href={site.github} target="_blank" rel="noreferrer" className="nav-link text-sm">
        GitHub
      </a>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="flex h-16 shrink-0 items-center text-sm">
      <a href={site.github} target="_blank" rel="noreferrer" className="nav-link">
        github.com/Stephen316
      </a>
    </footer>
  );
}
