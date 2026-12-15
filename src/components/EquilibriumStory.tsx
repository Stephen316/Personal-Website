import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Screenshot } from "@/content/site";
import { cardScrollPosition, centres, end, floorPosition, loopDistance, updateBuildingFloors } from "@/lib/equilibrium";
import { EquilibriumJourney } from "./EquilibriumJourney";
import { ProjectImage } from "./ProjectImage";
import "./EquilibriumStory.css";

type Props = { shot: Screenshot; preview?: boolean; enlarged?: boolean };
type Layout = "portrait" | "wide";

export function EquilibriumStory({ shot, preview, enlarged }: Props) {
  const screen = useRef<HTMLSpanElement>(null);
  const savedPosition = useRef<number | null>(null);
  const elapsed = useRef(0);
  const [layout, setLayout] = useState<Layout>();
  const [active, setActive] = useState(0);

  // The list, route, transition and zoom can all exist at the same time.
  // Mount the live SVG and its fonts only for a visible, moving preview.
  useEffect(() => {
    const el = screen.current!;
    const track = el.closest<HTMLElement>(".project-shot")!;
    if (track.closest(".project-flight")) return;
    const dialog = el.closest("dialog");
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const phone = matchMedia("(max-width: 720px) and (max-aspect-ratio: 4/5)");
    let nearby = false;
    const sync = () => {
      const mode = !preview && phone.matches ? "portrait" : "wide";
      setLayout(nearby && motion.matches && !(preview && document.hidden) ? mode : undefined);
    };
    const observer = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      sync();
    }, { rootMargin: preview ? "0px" : "300px" });
    observer.observe(dialog ?? track);
    motion.addEventListener("change", sync);
    phone.addEventListener("change", sync);
    if (preview) document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", sync);
      phone.removeEventListener("change", sync);
      if (preview) document.removeEventListener("visibilitychange", sync);
    };
  }, [preview]);

  useLayoutEffect(() => {
    const el = screen.current!;
    const track = el.closest<HTMLElement>(".project-shot")!;
    const dialog = el.closest("dialog");
    const resuming = savedPosition.current !== null;
    let position = savedPosition.current ?? 0;
    const pinned = () => !preview && !dialog && position > 0.01 && position < end - 0.01;
    if (!layout) {
      // Centre the poster after React has removed the much taller scroll track.
      if (pinned() && matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.scrollIntoView({ block: "center", behavior: "instant" });
      }
      savedPosition.current = null;
      el.removeAttribute("data-entered");
      return;
    }

    const parts = el.querySelectorAll<SVGGElement>("[data-floor-index]");
    if (preview) {
      // Only the project card simulates scrolling. Resume from the last
      // visible frame so time offscreen never skips part of the tour.
      el.dataset.entered = "";
      el.style.setProperty("--loop-distance", String(loopDistance));
      let start: number | undefined;
      let previous = floorPosition(cardScrollPosition(elapsed.current));
      updateBuildingFloors(parts, previous, innerWidth, innerHeight);
      let frame: number;
      const tick = (now: number) => {
        start ??= now - elapsed.current;
        elapsed.current = now - start;
        const scroll = cardScrollPosition(elapsed.current);
        const floor = floorPosition(scroll);
        if (floor !== previous) {
          updateBuildingFloors(parts, floor, innerWidth, innerHeight);
          const scene = Math.round(floor);
          if (scene !== Math.round(previous)) setActive(scene);
          previous = floor;
        }
        el.style.setProperty("--position", String(scroll));
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }

    const scroller = dialog ?? window;
    let frame = 0;

    const update = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      if (!height) return;
      let progress: number;
      if (dialog) {
        progress = dialog.scrollTop / Math.max(1, dialog.scrollHeight - dialog.clientHeight);
      } else {
        const bounds = track.getBoundingClientRect();
        // Measure from the sticky anchor, not the drifting preview, so its
        // movement cannot feed back into the animation's scroll progress.
        const pin = parseFloat(getComputedStyle(el.parentElement!).top);
        progress = (pin - bounds.top) / Math.max(1, bounds.height - height);
      }
      const scroll = Math.min(1, Math.max(0, progress)) * end;
      if (!dialog) {
        el.parentElement!.style.setProperty("--eq-progress", String(scroll / end));
      }
      if (!el.hasAttribute("data-entered") && scroll < 0.45 && top + height * 0.55 <= innerHeight) {
        el.dataset.entered = "";
      }
      position = scroll;
      el.style.setProperty("--position", String(scroll));
      const floor = floorPosition(scroll);
      updateBuildingFloors(parts, floor, innerWidth, innerHeight);
      setActive(Math.round(floor));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const restorePosition = () => {
      if (dialog) {
        dialog.scrollTop = position / end * (dialog.scrollHeight - dialog.clientHeight);
      } else if (pinned()) {
        const bounds = track.getBoundingClientRect();
        const pin = parseFloat(getComputedStyle(el.parentElement!).top);
        const travel = bounds.height - el.getBoundingClientRect().height;
        const delta = bounds.top + position / end * travel - pin;
        if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
      }
    };
    const resize = () => {
      restorePosition();
      schedule();
    };
    if (dialog && !resuming) {
      const small = track.querySelector<HTMLElement>(".equilibrium-screen");
      position = Number(small?.style.getPropertyValue("--position") || 0);
      dialog.focus({ preventScroll: true });
    }
    if (dialog || resuming) restorePosition();
    update();
    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      savedPosition.current = position;
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      if (!dialog) el.parentElement!.style.removeProperty("--eq-progress");
    };
  }, [layout, preview]);

  return (
    <span ref={screen} className={enlarged ? "equilibrium-zoom" : "equilibrium-screen"} data-playing={layout}
      data-loop={preview || undefined} data-returning={preview && active === centres.length - 1 || undefined}>
      <ProjectImage src={shot.image} alt={shot.alt} preview={preview} />
      {layout && <EquilibriumJourney active={active} portrait={layout === "portrait"} />}
    </span>
  );
}
