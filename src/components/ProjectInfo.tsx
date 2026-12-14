import type { Project } from "@/content/site";

export function ProjectInfo({ project }: { project: Project }) {
  return (
    <>
      <p className="project-summary leading-relaxed text-muted">{project.summary}</p>
      <ul aria-label="Technology" className="project-stack mt-3 flex flex-wrap gap-y-1 overflow-hidden font-mono text-xs text-muted">
        {project.stack.map((item) => <li key={item}>{item}</li>)}
      </ul>
      {project.links.length > 0 && (
        <div className="mt-1 -mb-3 flex flex-wrap gap-x-5 text-sm font-medium">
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
