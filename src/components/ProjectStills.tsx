import path from "node:path";
import sharp from "sharp";
import { images, projects } from "@/content/site";

// Only the first frame of each card belongs in the static page. Generate it
// from the same source as the responsive image, without shipping Sharp or a
// second copy of the project text to the browser.
export async function ProjectStills() {
  const first = new Set(projects.flatMap((project) => project.screenshots?.map((shot) => shot.image) ?? []));
  const rules = await Promise.all(Object.entries(images).filter(([, image]) => first.has(image)).map(async ([file, image]) => {
    // The three portrait screenshots each occupy 32% of their shared row.
    const width = image.width < image.height ? 164 : 512;
    const still = await sharp(path.join(process.cwd(), "src/content", file))
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 87, smartSubsample: true, effort: 5 })
      .toBuffer();
    return `.project-card img[src="${image.src}"]:not([data-loaded]){background:center/100% 100% no-repeat url(data:image/webp;base64,${still.toString("base64")})}`;
  }));
  return <style>{rules.join("")}</style>;
}
