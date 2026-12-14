import { ProjectCards } from "@/components/ProjectCards";
import { Scene } from "@/components/Scene";
import { Footer, Header } from "@/components/SiteFrame";
import { site } from "@/content/site";

export default function Home() {
  return (
    <div className="garden relative">
      <Scene />
      <div className="site-frame">
        <Header home />
        <main>
          <section className="hero">
            <h1 className="font-signature text-6xl font-normal italic sm:text-8xl">{site.name}</h1>
            <p className="mt-5 max-w-md text-lg text-muted">{site.intro}</p>
          </section>

          <section id="projects" aria-labelledby="projects-title" className="scroll-mt-10 pb-32">
            <h2 id="projects-title" className="section-title mb-6">Projects</h2>
            <ProjectCards />
          </section>
        </main>
        <Footer />
      </div>
    </div>
  );
}
