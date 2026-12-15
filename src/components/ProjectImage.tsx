import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";
import { projectPreview } from "@/lib/projectPreviews";

type Props = { src: StaticImageData; alt: string; className?: string; preview?: boolean };

const transparent = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

// Remember only the URLs of cards already seen. The expanding card and
// the destination page mount separate images, sometimes before the same
// original finishes downloading. Both can display the cached thumbnail.
const previews = new Map<string, string>();

function showPreview(image: HTMLImageElement | null) {
  if (!image || image.complete) return;
  const url = previews.get(image.src);
  if (url) image.style.background = `url("${url}") center / 100% 100% no-repeat`;
}

export function ProjectImage({ preview, src, alt, className }: Props) {
  if (preview) return <CardImage src={src} alt={alt} className={className} />;
  return (
    <Image ref={showPreview} src={src} alt={alt} className={className} unoptimized
      onLoad={(event) => { event.currentTarget.style.background = ""; }} />
  );
}

function CardImage({ src, alt, className }: Props) {
  const image = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<"waiting" | "near" | "original">("waiting");

  useEffect(() => {
    // The bank gets taller with the viewport width. Allow more decoding
    // time on wide screens without reaching the first card on initial load.
    const lead = Math.min(720, Math.max(460, Math.round(innerWidth * 0.45)));
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setState("near");
    }, { rootMargin: `${lead}px 0px` });
    observer.observe(image.current!);
    return () => observer.disconnect();
  }, []);

  const { file, width } = projectPreview(src);
  const sizes = src.width < src.height ? "(min-width: 760px) 100px, 30vw" : "(min-width: 760px) 312px, 90vw";
  return (
    <picture>
      {/* Without JavaScript, the browser goes straight to the responsive image. */}
      {state === "waiting" && <source media="(scripting: enabled)" srcSet={transparent} />}
      <img
        ref={image}
        className={className}
        alt={alt}
        width={src.width}
        height={src.height}
        style={{ aspectRatio: `${src.width} / ${src.height}` }}
        loading="lazy"
        decoding="async"
        sizes={`auto, ${sizes}`}
        srcSet={state === "original" ? undefined : `/previews/${file} ${width}w, ${src.src} ${src.width}w`}
        src={src.src}
        onLoad={({ currentTarget: { src, currentSrc } }) => {
          if (currentSrc !== src && !currentSrc.startsWith("data:")) previews.set(src, currentSrc);
        }}
        onError={() => setState("original")}
      />
    </picture>
  );
}
