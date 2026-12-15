import { GardenTools } from "@/components/GardenTools";
import { Lantern } from "@/components/Lantern";
import { ProjectCards } from "@/components/ProjectCards";
import { Scene } from "@/components/Scene";
import { Footer, Header } from "@/components/SiteFrame";
import { site } from "@/content/site";

export default function Home() {
  const [first, ...last] = site.name.split(" ");
  return (
    <div className="garden relative" id="garden">
      <link rel="preload" as="image" href="/sand.webp" fetchPriority="high" />
      <Scene />
      <Header home />
      <main>
        <section className="hero" aria-label="Garden">
          <div className="introduction">
            <h1 className="signature">
              {first} <em>{last.join(" ")}<Seal /></em>
            </h1>
            <p>{site.intro}</p>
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

// The initials are cut into a small vermilion seal.
function Seal() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 41" className="seal">
      <path fill="currentColor" fillRule="evenodd" d="M1 3Q1 1 4 1L29 1.4Q31 1 31 4L30.7 38Q31 40 28 40L3 39.5Q1 40 1 37ZM3 3.2 3.2 37.5 28.7 38 29 3.4Z" />
      <path d="M25 7H7v5h17v6H7M7 23v11m17-11v11M7 28h17M16 5v4m0 7v5m0 5v10" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" strokeLinejoin="round" />
    </svg>
  );
}
