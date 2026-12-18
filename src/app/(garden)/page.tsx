import type { Metadata } from "next";
import { ProjectCards } from "@/components/ProjectCards";
import { ProjectStills } from "@/components/ProjectStills";
import thumbnail from "@/content/homepage.jpg";

export const metadata: Metadata = {
  metadataBase: new URL("https://stephenharcourt.com"),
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
  return (
    <section id="projects" aria-labelledby="projects-title" className="project-index site-frame">
      <h2 id="projects-title" className="section-title">Projects</h2>
      <ProjectStills />
      <ProjectCards />
    </section>
  );
}
