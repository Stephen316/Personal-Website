import { ImageResponse } from "next/og";
import { projects, site } from "@/content/site";
import { projectSeo } from "@/lib/seo";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map(({ slug }) => ({ file: slug + ".png" }));
}

export async function GET(_request: Request, { params }: RouteContext<"/social/[file]">) {
  const { file } = await params;
  const project = projects.find(({ slug }) => file === slug + ".png");
  if (!project) return new Response(null, { status: 404 });

  return new ImageResponse(
    <div style={{
      display: "flex", flexDirection: "column", width: "100%", height: "100%",
      padding: 80, color: "#fff8e6", background: "linear-gradient(120deg, #102720, #31584e)",
    }}>
      <div style={{ fontSize: 32, color: "#efd099", letterSpacing: 4 }}>{site.name}</div>
      <div style={{ fontSize: 112, marginTop: 85 }}>{project.name}</div>
      <div style={{ fontSize: 46, marginTop: 20 }}>{projectSeo(project).topic || project.stack.join(" / ")}</div>
    </div>,
    { width: 1200, height: 630 },
  );
}
