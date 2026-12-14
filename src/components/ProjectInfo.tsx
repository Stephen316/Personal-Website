import type { Project } from "@/content/site";

export function ProjectInfo({ project }: { project: Project }) {
  return (
    <>
      <p className="project-summary text-pretty">{project.summary}</p>
      <ul aria-label="Technology" className="project-stack mt-4 flex flex-wrap gap-y-1 overflow-hidden font-mono text-[0.8125rem] leading-5 text-muted">
        {project.stack.map((item) => <li key={item}>{item}</li>)}
      </ul>
      {project.links.length > 0 && (
        <div className="mt-3 -mb-2 flex flex-wrap gap-x-6 text-sm font-medium">
          {project.links.map((link) => (
            <a key={link.href} href={link.href} target="_blank" rel="noreferrer" className="project-link relative">
              {link.label} ↗
            </a>
          ))}
        </div>
      )}
    </>
  );
}
