import Image, { type StaticImageData } from "next/image";
import { useCallback, useState } from "react";
import { projectPreview } from "@/lib/projectPreviews";

type Props = { src: StaticImageData; alt: string; className?: string; preview?: boolean };

// Remember only the URLs of downloaded thumbnails. The expanding card and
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
    <Image ref={showPreview} src={src} alt={alt} className={className} unoptimized placeholder="blur"
      onLoad={(event) => { event.currentTarget.style.background = ""; }} />
  );
}

function CardImage({ src, alt, className }: Props) {
  const [original, setOriginal] = useState(false);
  // An early request can finish or fail before React attaches the handlers.
  const ready = useCallback((image: HTMLImageElement | null) => {
    if (!image?.complete) return;
    if (!image.naturalWidth) {
      setOriginal(true);
      return;
    }
    image.style.background = "";
    if (image.currentSrc && image.currentSrc !== image.src) previews.set(image.src, image.currentSrc);
  }, []);
  const { file, width } = projectPreview(src);
  // Phone cards have two 24px gutters and 22px of padding on each side.
  const sizes = src.width < src.height
    ? "(min-width: 760px) 100px, calc((100vw - 92px) * .32)"
    : "(min-width: 760px) 312px, calc(100vw - 92px)";
  // Let the browser fetch the small previews from the initial HTML, behind
  // the garden artwork, even if a fast scroll gets ahead of hydration.
  return (
    // eslint-disable-next-line @next/next/no-img-element -- responsive candidates from the static export
    <img
      ref={ready}
      className={className}
      alt={alt}
      width={src.width}
      height={src.height}
      style={{
        aspectRatio: `${src.width} / ${src.height}`,
        background: src.blurDataURL ? `url("${src.blurDataURL}") center / 100% 100% no-repeat` : undefined,
      }}
      fetchPriority="low"
      decoding="async"
      sizes={sizes}
      srcSet={original ? undefined : `/previews/${file} ${width}w, ${src.src} ${src.width}w`}
      src={src.src}
      onLoad={(event) => ready(event.currentTarget)}
      onError={() => setOriginal(true)}
    />
  );
}
