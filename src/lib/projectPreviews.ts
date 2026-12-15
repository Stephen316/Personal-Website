import type { StaticImageData } from "next/image";

// Halving the source preserves fine UI text better than resampling it to
// a specific card width. Keep Next's content hash in the exported URL.
export function projectPreview(image: StaticImageData) {
  const name = image.src.split("/").pop()!;
  const width = Math.ceil(image.width / 2);
  return { file: `${width}-${name}`, width };
}
