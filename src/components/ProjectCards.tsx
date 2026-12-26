"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { Arrow } from "./SiteFrame";
import { GlassCard } from "@/components/GlassCard";
import { pinPond, takeReturn } from "@/components/PondBackdrop";
import { ProjectInfo } from "@/components/ProjectInfo";
import { ProjectScreenshots } from "@/components/ProjectScreenshots";
import { ProjectView } from "@/components/ProjectView";
import { projects, type Project } from "@/content/site";

const href = (p: Project) => `/projects/${p.slug}`;

type Flight = {
  project: Project;
  card: HTMLElement;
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
    setFlight({ project, card });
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
    const { card, project, returnFrom } = flight;
    const back = returnFrom !== undefined;
    const unpin = back ? undefined : pinPond();
    const animations: Animation[] = [];
    let left = false;
    let live = true;
    let completed = false;
    const name = card.querySelector<HTMLElement>(".project-name")!;
    const hold = (e: Event) => e.preventDefault();
    const release = () => {
      removeEventListener("wheel", hold);
      removeEventListener("touchmove", hold);
    };
    const finish = () => {
      if (!live || completed) return;
      completed = true;
      clearTimeout(deadline);
      release();
      if (back) {
        close(name);
        return;
      }
      left = true;
      const url = href(project);
      // The portal is only an animation, never a usable project page.
      // If client navigation stalls, request the exported document directly.
      deadline = window.setTimeout(() => {
        if (!live) return;
        close(name);
        if (location.pathname !== url) location.assign(url);
      }, 1500);
      router.push(url);
    };
    // Paused animations may never resolve or reject their finished promises.
    let deadline = window.setTimeout(finish, DURATION + 250);
    const play = () => {
      if (!live || completed) return;
      if (back && card.getBoundingClientRect().bottom > innerHeight) {
        card.scrollIntoView({ block: "center", behavior: "instant" });
      }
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

      // Only the foreground changes. Leave the live pond in place.
      const foreground = ".project-index > h2, :scope > footer, .hero, .garden-sand, .garden-bank";
      card.closest(".garden")?.querySelectorAll(foreground).forEach((el) => {
        const bounds = el.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= innerHeight) return;
        run(el, [{ opacity: 1 }, { opacity: 0 }], 0, 210, "ease-out");
      });
      root.querySelectorAll("header, main > a, .album-caption, .project-about, footer").forEach((el, i) => {
        run(el, [{ opacity: 0, transform: move(0, i < 2 ? -10 : 24) }, { opacity: 1, transform: "none" }], 290 + i * 30, 320, "ease-out");
      });

      Promise.all(animations.map((animation) => animation.finished)).then(finish, finish);
    };
    // On return Next first restores the hash position. Measure after that
    // scroll, with the project still covering the list.
    addEventListener("wheel", hold, { passive: false });
    addEventListener("touchmove", hold, { passive: false });
    const frame = back ? requestAnimationFrame(play) : 0;
    if (!back) play();
    return () => {
      live = false;
      clearTimeout(deadline);
      cancelAnimationFrame(frame);
      animations.forEach((animation) => animation.cancel());
      release();
      unpin?.();
      if (left) close();
    };
  }, [flight, close, router]);

  return (
    <div ref={layer} aria-hidden="true" className="project-flight fixed inset-0 z-50 overflow-hidden">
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
