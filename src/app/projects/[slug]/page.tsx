import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PondBackdrop } from "@/components/PondBackdrop";
import { ProjectView } from "@/components/ProjectView";
import { JsonLd, projectSeo, person } from "@/lib/seo";
import { projects, site } from "@/content/site";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();
  const { title, description, url, image } = projectSeo(project);
  const images = [{ url: image, width: 1200, height: 630, alt: title }];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: site.name, title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();
  const { url, description, image } = projectSeo(project);
  const repository = project.links.find(({ href }) => href.startsWith("https://github.com/"));
  return (
    <div className="pond-page flex flex-1 flex-col">
      <JsonLd graph={[person, {
        "@type": "SoftwareSourceCode",
        name: project.name,
        url,
        image,
        description,
        codeRepository: repository?.href,
        contributor: { "@id": person["@id"] },
      }, {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.origin },
          { "@type": "ListItem", position: 2, name: project.name, item: url },
        ],
      }]} />
      <PondBackdrop />
      <ProjectView project={project} />
    </div>
  );
}
