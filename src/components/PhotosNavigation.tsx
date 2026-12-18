"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import "./PhotosNavigation.css";

const Navigate = createContext<((href: string, back: boolean) => void) | null>(null);

// Stay mounted while both routes swap under one camera slide.
export function PhotosNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pending = useRef<{ href: string; resolve: () => void } | null>(null);
  const busy = useRef(false);

  useLayoutEffect(() => {
    if (pending.current?.href.split("#")[0] !== pathname) return;
    pending.current.resolve();
    pending.current = null;
  }, [pathname]);

  const navigate = (href: string, back: boolean) => {
    if (busy.current || href === pathname) return;
    busy.current = true;
    const root = document.documentElement;
    root.dataset.photosSlide = back ? "back" : "forward";
    const transition = document.startViewTransition(() => new Promise<void>((resolve) => {
      pending.current = { href, resolve };
      router.push(href);
    }));
    void transition.finished.catch(() => {}).finally(() => {
      delete root.dataset.photosSlide;
      busy.current = false;
    });
  };

  return <Navigate.Provider value={navigate}>{children}</Navigate.Provider>;
}

export function PhotosLink({ back = false, children, className, label }: {
  back?: boolean;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  const navigate = useContext(Navigate);
  const href = back ? "/#about" : "/about/photos";
  return (
    <Link href={href} className={className} aria-label={label} onNavigate={(event) => {
      if (!navigate || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      event.preventDefault();
      navigate(href, back);
    }}>{children}</Link>
  );
}
