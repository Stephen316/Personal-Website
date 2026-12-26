import type { MetadataRoute } from "next";
import { projects, site } from "@/content/site";

export const dynamic = "force-static";

const { origin } = site;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${origin}/` },
    { url: `${origin}/about/photos` },
    ...projects.map(({ slug }) => ({ url: `${origin}/projects/${slug}` })),
  ];
}
