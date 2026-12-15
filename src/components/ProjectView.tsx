import Link from "next/link";
import { projects, type Project } from "@/content/site";
import { GlassCard } from "@/components/GlassCard";
import { ProjectInfo } from "@/components/ProjectInfo";
import { ProjectScreenshots } from "@/components/ProjectScreenshots";
import { Arrow, Footer, Header } from "@/components/SiteFrame";
import { AllProjects } from "@/components/PondBackdrop";

function ProjectDescription({ text }: { text: string }) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  if (lines.length > 0 && lines.every((line) => /^[-*]\s+/.test(line))) {
    return (
      <ul className="list-disc space-y-2 pl-6 leading-relaxed text-muted">
        {lines.map((line, index) => <li key={index}>{line.replace(/^[-*]\s+/, "")}</li>)}
      </ul>
    );
  }

  return <p className="whitespace-pre-line leading-relaxed text-muted">{text}</p>;
}

// The same view is used on the route and during the flight.
export function ProjectView({ project }: { project: Project }) {
  const index = projects.findIndex((p) => p.slug === project.slug);
  const previous = projects[(index + projects.length - 1) % projects.length];
  const next = projects[(index + 1) % projects.length];
  return (
    <div className="project-view flex flex-1 flex-col">
      <Header />
      <main className="site-frame flex-1 pt-6 pb-16">
        <AllProjects slug={project.slug} />
        <h1 className="project-title mt-4 mb-7 font-signature leading-none font-normal italic">
          {project.name}
        </h1>
        <section className="project-info">
          <GlassCard>
            <ProjectInfo project={project} />
          </GlassCard>
        </section>
        <ProjectScreenshots shots={project.screenshots} />

        {project.about && (
          <section className="project-about mt-7">
            <h2 className="section-title mb-6">About</h2>
            <GlassCard>
              <h3 className="project-heading mb-3">What it does</h3>
              <ProjectDescription text={project.about.what} />
              <h3 className="project-heading mt-5 mb-3">How it&apos;s built</h3>
              <ProjectDescription text={project.about.built} />
            </GlassCard>
          </section>
        )}
        <nav className="project-nav" aria-label="Project navigation">
          <Link className="nav-link" prefetch={false} href={`/projects/${previous.slug}`}>
            <Arrow direction="left" /> Previous project <span>{previous.name}</span>
          </Link>
          <Link className="next-project nav-link" prefetch={false} href={`/projects/${next.slug}`}>
            Next project <span>{next.name}</span> <Arrow direction="right" />
          </Link>
        </nav>
      </main>
      <Footer />
    </div>
  );
}
