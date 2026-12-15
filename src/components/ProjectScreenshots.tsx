"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Screenshot } from "@/content/site";
import equilibrium from "@/content/screenshots/equilibrium.webp";
import repoworld from "@/content/screenshots/repoworld.webp";
import { EquilibriumStory } from "./EquilibriumStory";
import { ProjectImage } from "./ProjectImage";
import { RepoWorldFeed } from "./RepoWorldFeed";

export function ProjectScreenshots({ shots, preview = false }: { shots?: Screenshot[]; preview?: boolean }) {
  if (!shots?.length) return null;
  return (
    <div className="project-shots">
      {shots.map((shot) => <Screen key={shot.image.src} shot={shot} preview={preview} />)}
    </div>
  );
}

function Screen({ shot, preview }: { shot: Screenshot; preview: boolean }) {
  const { image, alt, albumFade } = shot;
  const frame = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [second, setSecond] = useState(false);
  const cover = albumFade?.covers[second ? 1 : 0];
  const isEquilibrium = image.src === equilibrium.src;
  const feed = !preview && image.src === repoworld.src && <RepoWorldFeed />;

  // Change tracks once per crossing. Keep a manual choice until the next
  // crossing and let the CSS fade finish even if scrolling stops.
  useEffect(() => {
    const el = frame.current;
    if (!albumFade || !el || el.closest(".project-flight")) return;
    let past = false;
    const update = () => {
      const { top, height } = el.getBoundingClientRect();
      const threshold = innerHeight * (preview ? 0.5 : 0.58);
      const next = scrollY > 0 && top + height / 2 < threshold;
      if (next !== past) {
        past = next;
        setSecond(next);
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [albumFade, preview]);

  const pictures = isEquilibrium ? <EquilibriumStory shot={shot} preview={preview} /> : (
    <>
      <ProjectImage src={image} alt={alt} preview={preview} />
      {feed}
      {albumFade && <ProjectImage className="next-cover" src={albumFade.nextImage} alt="" preview={preview} />}
    </>
  );

  return (
    <div className="project-shot" ref={frame} data-second={second || undefined}>
      {preview ? pictures : (
        <>
          <button type="button" className="expand-shot" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
            <span className="sr-only">{isEquilibrium ? "Enlarge preview. " : "Enlarge screenshot. "}</span>
            {pictures}
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6" />
            </svg>
          </button>
          {cover && (
            <div className="album-caption">
              <Image src={cover.image} alt="" width={40} height={40} unoptimized />
              <span aria-live="polite">{cover.title}</span>
              <button type="button" onClick={() => setSecond(!second)}>
                Next cover
                <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M2 2l9 6-9 6zM12 2h2v12h-2z" />
                </svg>
              </button>
            </div>
          )}
          <dialog ref={dialog} className="shot-dialog" aria-label={isEquilibrium ? "Enlarged Equilibrium preview" : "Enlarged screenshot"} onClick={() => dialog.current?.close()}>
            {isEquilibrium ? <EquilibriumStory shot={shot} enlarged /> : (
              <ProjectImage src={albumFade && second ? albumFade.nextImage : image} alt={alt} />
            )}
            {feed}
            <button type="button" aria-label="Close screenshot">×</button>
          </dialog>
        </>
      )}
    </div>
  );
}
