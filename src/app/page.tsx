import { GardenName } from "@/components/GardenName";
import { GardenTools } from "@/components/GardenTools";
import { Lantern } from "@/components/Lantern";
import { ProjectCards } from "@/components/ProjectCards";
import { Scene } from "@/components/Scene";
import { Footer, Header } from "@/components/SiteFrame";
import { site } from "@/content/site";

export default function Home() {
  return (
    <div className="garden relative" id="garden">
      <link rel="preload" as="image" href="/sand.webp" fetchPriority="high" />
      <Scene />
      <Header home />
      <main>
        <section className="hero" aria-label="Garden">
          <div className="introduction">
            <GardenName />
            <p>{site.intro.map((line) => <span className="block" key={line}>{line} </span>)}</p>
          </div>
          <Lantern />
          <GardenTools />
        </section>

        <section id="projects" aria-labelledby="projects-title" className="project-index site-frame">
          <h2 id="projects-title" className="section-title">Projects</h2>
          <ProjectCards />
        </section>
      </main>
      <Footer />
    </div>
  );
}
