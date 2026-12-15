"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { Arrow } from "./SiteFrame";
import { GlassCard } from "@/components/GlassCard";
import { handOff, takeReturn, takeWater } from "@/components/PondBackdrop";
import { ProjectInfo } from "@/components/ProjectInfo";
import { ProjectScreenshots } from "@/components/ProjectScreenshots";
import { ProjectView } from "@/components/ProjectView";
import { projects, type Project } from "@/content/site";
import { SCATTER_EVENT } from "@/lib/koi";

const href = (p: Project) => `/projects/${p.slug}`;

type Flight = {
  project: Project;
  card: HTMLElement;
  point?: { x: number; y: number };
  returnFrom?: number;
};

export function ProjectCards() {
  const [flight, setFlight] = useState<Flight | null>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const close = useCallback((target?: HTMLElement) => {
    restoreFocus.current = target ?? null;
    setFlight(null);
  }, []);
  useLayoutEffect(() => {
    if (!flight && restoreFocus.current) {
      restoreFocus.current.focus({ preventScroll: true });
      restoreFocus.current = null;
    }
  }, [flight]);
  const onListReady = useCallback((list: HTMLOListElement | null) => {
    if (!list) return;
    const back = takeReturn();
    if (!back) return;
    const project = projects.find((p) => p.slug === back.slug);
    const card = list.querySelector<HTMLElement>(`[data-project="${back.slug}"]`);
    if (project && card) setFlight({ project, card, returnFrom: back.top });
  }, []);

  const open = (e: MouseEvent<HTMLAnchorElement>, project: Project) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const card = e.currentTarget.closest<HTMLElement>(".project-card");
    if (!card) return;
    e.preventDefault();
    if (flight) return;
    const box = e.currentTarget.getBoundingClientRect();
    const point = e.detail ? { x: e.clientX, y: e.clientY } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    setFlight({ project, card, point });
  };

  return (
    <>
      <ol ref={onListReady} inert={!!flight} className="project-list">
        {projects.map((p) => (
          <li key={p.slug} data-project={p.slug} className={`project-card ${flight?.project === p ? "opacity-0" : ""}`}>
            <GlassCard>
              <div>
                <h3 className="project-heading">
                  {/* Windows static exports only serve the full route at the URL Next expects. */}
                  <Link href={href(p)} prefetch={false} onClick={(e) => open(e, p)} className="project-name inline-block">
                    {p.name}
                  </Link>
                  <span className="open-project"><Arrow direction="right" /></span>
                </h3>
                <ProjectInfo project={p} />
              </div>
              <ProjectScreenshots shots={p.screenshots} preview />
            </GlassCard>
          </li>
        ))}
      </ol>
      {flight && createPortal(<ProjectFlight flight={flight} close={close} />, document.body)}
    </>
  );
}

const DURATION = 760;
const EASE = "cubic-bezier(0.32, 0, 0.12, 1)";

function ProjectFlight({ flight, close }: { flight: Flight; close: (target?: HTMLElement) => void }) {
  const router = useRouter();
  const layer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = layer.current!;
    const { card, point, project, returnFrom } = flight;
    const back = returnFrom !== undefined;
    const pond = root.querySelector<HTMLElement>(".flight-water")!;
    const water = takeWater(point && { ...point, start: performance.now(), duration: DURATION });
    pond.append(water.canvas);
    if (!back) dispatchEvent(new Event(SCATTER_EVENT));

    const animations: Animation[] = [];
    let left = false;
    let live = true;
    const play = () => {
      if (back && card.getBoundingClientRect().bottom > innerHeight) {
        card.scrollIntoView({ block: "center", behavior: "instant" });
      }
      const name = card.querySelector<HTMLElement>(".project-name")!;
      const from = name.getBoundingClientRect();
      const title = root.querySelector<HTMLElement>("h1")!;
      const to = title.getBoundingClientRect();
      const scale = parseFloat(getComputedStyle(name).fontSize) / parseFloat(getComputedStyle(title).fontSize);
      const start = card.getBoundingClientRect();
      const info = root.querySelector<HTMLElement>(".project-info")!;
      const end = info.getBoundingClientRect();
      const summary = (panel: HTMLElement) => panel.querySelector(".project-summary")!.getBoundingClientRect();
      const before = summary(card);
      const after = summary(info);
      const inset = (before.top - start.top) - (after.top - end.top);
      const move = (x: number, y: number) => `translate3d(${x}px, ${y}px, 0)`;
      // Use one timeline for both directions, including each stagger's delay.
      const run = (el: Element, frames: Keyframe[], delay = 0, duration = DURATION, easing = EASE) => {
        const animation = el.animate(frames, { duration, delay, easing, fill: "both" });
        if (back) {
          animation.currentTime = DURATION;
          animation.playbackRate = -1.32;
          animation.play();
        }
        animations.push(animation);
      };

      // Let the neighbouring cards drift clear before the title crosses them.
      const list = card.parentElement!;
      for (const other of list.children) {
        if (other === card) continue;
        const bounds = other.getBoundingClientRect();
        if (bounds.bottom < 0 || bounds.top > innerHeight) continue;
        run(other, [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: move(0, bounds.top < start.top ? -32 : 32) },
        ], 0, 210, "ease-out");
      }

      // Move the thumbnail out of the card as the title detaches.
      const previews = card.querySelectorAll(".project-shot");
      root.querySelectorAll(".expand-shot").forEach((shot, i) => {
        const small = previews[i].getBoundingClientRect();
        const large = shot.getBoundingClientRect();
        run(shot, [
          { transform: `${move(small.left - large.left, small.top - large.top)} scale(${small.width / large.width})` },
          { transform: "none" },
        ]);
      });
      // On wide cards the thumbnail occupies part of the text column. Let
      // it clear the copy before fading in the full-width paragraph.
      if (before.width < after.width - 1) {
        const copy = root.querySelector<HTMLElement>(".flight-copy")!;
        Object.assign(copy.style, {
          left: `${before.left}px`, top: `${before.top}px`, width: `${before.width}px`,
        });
        run(copy, [{ transform: "none" }, { transform: move(after.left - before.left, after.top - before.top) }]);
        run(copy, [{ opacity: 1 }, { opacity: 0 }], 0, 130, "ease-out");
        run(info.querySelector(".panel-copy")!, [{ opacity: 0 }, { opacity: 1 }], 245, 220, "ease-out");
      }
      const nextCover = root.querySelector(".expand-shot .next-cover");
      if (nextCover && card.querySelector("[data-second]")) {
        run(nextCover, [{ opacity: 1 }, { opacity: 0 }]);
      }
      run(info, [{ transform: move(start.left - end.left, start.top + inset - end.top) }, { transform: "none" }]);
      run(info.querySelector(".glass-panel")!, [
        { top: `-${inset}px`, height: `${start.height}px` },
        { top: "0px", height: `${end.height}px` },
      ]);
      const oldName = root.querySelector<HTMLElement>(".flight-name")!;
      oldName.style.left = `${from.left}px`;
      oldName.style.top = `${from.top}px`;
      const dx = from.left - to.left;
      const dy = from.top - to.top + (from.height - to.height * scale) / 2;
      run(oldName, [
        { opacity: 1, transform: "none" },
        { opacity: 0, offset: 0.21 },
        { opacity: 0, transform: move(-dx, -dy) },
      ]);
      run(title, [
        { opacity: 0, transform: `${move(dx, dy)} scale(${scale})` },
        { opacity: 0, offset: 0.18 },
        { opacity: 1, offset: 0.4 },
        { opacity: 1, transform: "none" },
      ]);

      // Expand a feathered window into the live pond from the tap. The
      // canvas itself stays fixed, so the water never scales with the mask.
      const x = point?.x ?? start.left + start.width / 2;
      const y = point?.y ?? start.top + start.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      pond.style.maskPosition = `calc(50% + ${x - innerWidth / 2}px) calc(50% + ${y - innerHeight / 2}px)`;
      run(pond, [
        { maskSize: "0px 0px", opacity: 0 },
        { opacity: 1, offset: 0.25 },
        { maskSize: `${radius * 3}px ${radius * 3}px`, opacity: 1 },
      ], 0, 610, "cubic-bezier(0.34,0.12,0.22,1)");
      root.querySelectorAll("header, main > a, .album-caption, .project-about, footer").forEach((el, i) => {
        run(el, [{ opacity: 0, transform: move(0, i < 2 ? -10 : 24) }, { opacity: 1, transform: "none" }], 290 + i * 30, 320, "ease-out");
      });

      Promise.all(animations.map((animation) => animation.finished)).then(() => {
        if (!live) return;
        if (back) {
          close(name);
        } else {
          left = true;
          handOff(water);
          router.push(href(project));
        }
      }, () => {});
    };
    // On return Next first restores the hash position. Measure after that
    // scroll, with the project still covering the list.
    const frame = back ? requestAnimationFrame(play) : 0;
    if (!back) play();
    const hold = (e: Event) => e.preventDefault();
    addEventListener("wheel", hold, { passive: false });
    addEventListener("touchmove", hold, { passive: false });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      animations.forEach((animation) => animation.cancel());
      removeEventListener("wheel", hold);
      removeEventListener("touchmove", hold);
      if (left) close();
      else {
        water.stop();
        water.canvas.remove();
      }
    };
  }, [flight, close, router]);

  return (
    <div ref={layer} aria-hidden="true" className="project-flight fixed inset-0 z-50 overflow-hidden">
      <div className="flight-water absolute inset-0 bg-water" />
      <div inert className="absolute inset-x-0 bottom-0 flex flex-col" style={{ top: -(flight.returnFrom ?? 0) }}>
        <ProjectView project={flight.project} />
      </div>
      <span className="flight-name project-heading absolute text-ink">{flight.project.name}</span>
      <div inert className="flight-copy absolute">
        <ProjectInfo project={flight.project} />
      </div>
    </div>
  );
}
