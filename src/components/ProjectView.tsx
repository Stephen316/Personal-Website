import type { Project } from "@/content/site";
import { ProjectInfo } from "@/components/ProjectInfo";
import { Footer, Header } from "@/components/SiteFrame";
import { AllProjects } from "@/components/PondBackdrop";

// The same view is used on the route and during the flight. Its first panel
// shares the card's text metrics, so no line breaks change while it moves.
export function ProjectView({ project }: { project: Project }) {
  return (
    <div className="site-frame project-view flex flex-1 flex-col">
      <Header />
      <main className="max-w-3xl flex-1 pt-6 pb-24">
        <AllProjects slug={project.slug} />
        <h1 className="project-title mt-4 mb-7 font-signature leading-none font-normal italic">
          {project.name}
        </h1>
        <section className="project-info relative">
          <div className="glass-panel absolute inset-0" />
          <div className="relative p-6">
            <ProjectInfo project={project} />
          </div>
        </section>

        {project.about && (
          <section className="project-about mt-7">
            <h2 className="section-title mb-6">About</h2>
            <div className="glass-panel p-6 sm:p-8">
              <h3 className="project-heading mb-3">What it does</h3>
              <p className="leading-relaxed text-muted">{project.about.what}</p>
              <h3 className="project-heading mt-5 mb-3">How it&apos;s built</h3>
              <p className="leading-relaxed text-muted">{project.about.built}</p>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
