import type { Metadata } from "next";
import { buildSync } from "esbuild";
import { ProjectCards } from "@/components/ProjectCards";
import { ProjectStills } from "@/components/ProjectStills";
import { site } from "@/content/site";
import { JsonLd, person } from "@/lib/seo";
import thumbnail from "@/content/homepage.jpg";

export const metadata: Metadata = {
  metadataBase: new URL(site.origin),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    images: [{
      url: thumbnail.src,
      width: thumbnail.width,
      height: thumbnail.height,
      type: "image/jpeg",
      alt: "Stephen Harcourt’s homepage at night, with his name and introduction beside a lantern-lit rock garden.",
    }],
  },
  twitter: { card: "summary_large_image" },
};

export default function Home() {
  const opening = buildSync({
    entryPoints: ["src/lib/openingRake.ts"], bundle: true, minify: true,
    platform: "browser", write: false, target: "es2020",
  }).outputFiles[0].text;
  return (
    <section id="projects" aria-labelledby="projects-title" className="project-index site-frame">
      <script dangerouslySetInnerHTML={{ __html: opening }} />
      <JsonLd graph={[person, {
        "@type": "WebSite",
        name: site.name,
        url: site.origin,
        author: { "@id": person["@id"] },
      }]} />
      <h2 id="projects-title" className="section-title">Projects</h2>
      <ProjectStills />
      <ProjectCards />
    </section>
  );
}
