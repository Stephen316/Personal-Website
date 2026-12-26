import { images, projects } from "@/content/site";
import { projectPreview } from "@/lib/projectPreviews";

// Reuse the card's responsive candidate while a high-DPI original loads.
// Ordinary displays share one request for the background and the img.
export function ProjectStills() {
  const first = new Set(projects.flatMap((project) => project.screenshots?.map((shot) => shot.image) ?? []));
  const rules = Object.values(images).filter(image => first.has(image)).map(image => {
    const { file } = projectPreview(image);
    return `.project-card img[src="${image.src}"]:not([data-loaded]){background:center/100% 100% no-repeat url(/previews/${file})}`;
  });
  return <style>{rules.join("")}</style>;
}
