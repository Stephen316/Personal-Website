import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import posts from "@/content/screenshots/repoworld-feed.webp";
import "./RepoWorldFeed.css";

export function RepoWorldFeed() {
  const viewport = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = viewport.current!;
    if (el.closest("dialog, .project-flight")) return;
    // Both the page and the enlarged view inherit the same position.
    const shot = el.closest<HTMLElement>(".project-shot")!;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const update = () => {
      if (!motion.matches) return;
      const { top, height } = shot.getBoundingClientRect();
      // Start when the screenshot enters, or at the top of the page if
      // already visible. Finish while the lower half is still on screen.
      const travelled = Math.max(0, Math.min(scrollY, innerHeight - top));
      const remaining = Math.max(0, top + height / 2);
      const progress = travelled / Math.max(1, travelled + remaining);
      shot.style.setProperty("--feed-progress", String(progress));
    };
    const start = () => {
      if (!motion.matches) return;
      // The next posts start just outside the clip, where native lazy
      // loading would wait for the user's first scroll to request them.
      el.querySelector("img")!.loading = "eager";
      update();
    };
    start();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    motion.addEventListener("change", start);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      motion.removeEventListener("change", start);
    };
  }, []);

  return (
    <span ref={viewport} className="repoworld-feed" aria-hidden="true">
      <span className="repoworld-strip">
        <Image src={posts} alt="" unoptimized onLoad={() => viewport.current?.setAttribute("data-ready", "")} />
      </span>
    </span>
  );
}
