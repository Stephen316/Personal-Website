import { ProjectCards } from "@/components/ProjectCards";

export default function Home() {
  return (
    <section id="projects" aria-labelledby="projects-title" className="project-index site-frame">
      <h2 id="projects-title" className="section-title">Projects</h2>
      <ProjectCards />
    </section>
  );
}
