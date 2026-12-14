import { ProjectCards } from "@/components/ProjectCards";
import { Scene } from "@/components/Scene";
import { Arrow, Footer, Header } from "@/components/SiteFrame";
import { site } from "@/content/site";

export default function Home() {
  return (
    <div className="garden relative">
      <Scene />
      <div className="site-frame">
        <Header home />
        <main>
          <section className="hero">
            <h1 className="font-signature font-normal italic">{site.name}</h1>
            <p className="mt-5 max-w-[36ch] text-lg leading-relaxed text-balance sm:text-xl">{site.intro}</p>
            <a href="#projects" className="jump-link group mt-5 inline-flex min-h-11 items-center gap-3 font-medium">
              Projects
              <Arrow className="rotate-90 motion-safe:transition-transform motion-safe:group-hover:translate-y-1" />
            </a>
          </section>

          <section id="projects" aria-labelledby="projects-title" className="scroll-mt-10 pb-16 sm:pb-24">
            <h2 id="projects-title" className="section-title mb-6">Projects</h2>
            <ProjectCards />
          </section>
        </main>
        <Footer />
      </div>
    </div>
  );
}
