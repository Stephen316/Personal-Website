import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Screenshot } from "@/content/site";
import artwork from "@/content/screenshots/equilibrium-story.webp";
import portrait from "@/content/screenshots/equilibrium-portrait.webp";
import "./EquilibriumStory.css";

// Scene centres in screen heights. The opening floor plan and rooftop each
// occupy one screen, then the four floor descriptions occupy 68% each.
const centres = [1, 1.84, 2.52, 3.2, 3.88];
const end = centres[centres.length - 1];
const clamp = (n: number) => Math.min(1, Math.max(0, n));

type Props = { shot: Screenshot; preview?: boolean; enlarged?: boolean };

export function EquilibriumStory({ shot, preview, enlarged }: Props) {
  const screen = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = screen.current!;
    const track = el.closest<HTMLElement>(".project-shot")!;
    if (track.closest(".project-flight")) return;
    const dialog = el.closest("dialog");
    const scroller = dialog ?? window;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const phone = matchMedia("(max-width: 720px) and (max-aspect-ratio: 4/5)");
    let frame = 0;
    let pending: HTMLImageElement | undefined;
    let nearby = false;
    let position = -1;
    const pinned = () => !preview && !dialog && position > 0.01 && position < end - 0.01;

    const update = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      if (!height) return;
      let progress: number;
      if (dialog) {
        progress = dialog.scrollTop / Math.max(1, dialog.scrollHeight - dialog.clientHeight);
      } else if (preview) {
        // The small card travels with the list. Never pin the whole project list.
        progress = (innerHeight * 0.94 - top - height / 2) / (innerHeight * 0.72);
      } else {
        const bounds = track.getBoundingClientRect();
        progress = (top - bounds.top) / Math.max(1, bounds.height - height);
      }
      const next = clamp(progress) * end;
      // Fetch the artwork ahead of the card, but draw the plan only once
      // there is enough of the frame on screen to see it.
      if (!el.hasAttribute("data-entered") && next < 0.45 && top + height * 0.55 <= innerHeight) {
        el.dataset.entered = "";
      }
      if (position === next) return;
      position = next;
      const floor = centres.reduce((best, centre, i) =>
        Math.abs(centre - position) < Math.abs(centres[best] - position) ? i : best, 0);
      setActive(floor);
      el.style.setProperty("--position", String(position));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Keep the same point in the sequence when a rotation resizes the track.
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
    const stop = () => {
      pending = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
    };
    const play = (changingLayout = false) => {
      if (changingLayout) {
        restorePosition();
      } else if (dialog) {
        const small = track.querySelector<HTMLElement>(".equilibrium-screen");
        // The fixed close button otherwise receives Page Down and arrow keys.
        dialog.focus({ preventScroll: true });
        dialog.scrollTop = Number(small?.style.getPropertyValue("--position") || 0) / end
          * (dialog.scrollHeight - dialog.clientHeight);
      }
      update();
      scroller.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", resize);
    };
    const sync = () => {
      stop();
      if (!motion.matches) {
        const keepInView = el.hasAttribute("data-playing") && nearby && pinned();
        el.removeAttribute("data-playing");
        if (keepInView) el.scrollIntoView({ block: "center", behavior: "instant" });
        return;
      }
      if (!nearby) return;
      const layout = !preview && phone.matches ? "portrait" : "wide";
      if (layout === el.dataset.playing) return play();

      const image = new window.Image();
      pending = image;
      image.src = layout === "portrait" ? portrait.src : artwork.src;
      image.decode().then(() => {
        if (image !== pending) return;
        const changingLayout = !!el.dataset.playing;
        el.style.setProperty("--art", `url("${image.src}")`);
        el.removeAttribute("data-failed");
        el.dataset.playing = layout;
        play(changingLayout);
      }, () => {
        if (image !== pending) return;
        el.dataset.failed = "";
        el.removeAttribute("data-playing");
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      sync();
    }, { rootMargin: "300px" });
    observer.observe(dialog ?? track);
    motion.addEventListener("change", sync);
    phone.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", sync);
      phone.removeEventListener("change", sync);
      stop();
    };
  }, [preview]);

  return (
    <span ref={screen} className={enlarged ? "equilibrium-zoom" : "equilibrium-screen"}>
      <Image src={shot.image} alt={shot.alt} unoptimized />
      <span className="equilibrium-animation" aria-hidden="true">
        <span className="equilibrium-intro">
          <span className="equilibrium-plan" />
          <span className="equilibrium-wordmark" />
          <span className="equilibrium-cue" />
        </span>
        <span className="equilibrium-journey">
          {centres.map((centre, i) => (
            <span key={centre} data-active={active === i || undefined}
              style={{ "--row": 150 + i * 630, "--centre": centre } as CSSProperties}>
              <span className="equilibrium-copy" />
              <span className="equilibrium-building" />
              <span className="equilibrium-readout" />
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
