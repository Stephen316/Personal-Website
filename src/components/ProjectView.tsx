import Link from "next/link";
import type { Ref } from "react";
import type { Project } from "@/content/site";
import { ProjectInfo } from "@/components/ProjectInfo";
import { Footer, Header } from "@/components/SiteFrame";

// The opening transition also renders this view. The flight measures the
// title's line box, which must stay the same height as its font size.
export function ProjectView({ project, titleRef, hideTitle }: { project: Project; titleRef?: Ref<HTMLHeadingElement>; hideTitle?: boolean }) {
  return (
    <div className="site-frame flex flex-1 flex-col text-foam">
      <Header />
      <main className="max-w-3xl flex-1 pt-3 pb-16 sm:pt-8">
        <Link href="/#projects" className="nav-link text-sm font-medium">
          ← All projects
        </Link>
        <h1 ref={titleRef} className={`project-title mt-3 mb-8 font-signature leading-none font-normal italic ${hideTitle ? "invisible" : ""}`}>
          {project.name}
        </h1>

        <section className="glass-panel text-base leading-relaxed sm:text-lg">
          <ProjectInfo project={project} />
        </section>

        {project.about && (
          <section className="mt-10">
            <h2 className="section-title mb-4">About</h2>
            <div className="glass-panel">
              <h3 className="project-heading mb-2">What it does</h3>
              <p className="leading-relaxed text-pretty">{project.about.what}</p>
              <h3 className="project-heading mt-6 mb-2">How it&apos;s built</h3>
              <p className="leading-relaxed text-pretty">{project.about.built}</p>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
