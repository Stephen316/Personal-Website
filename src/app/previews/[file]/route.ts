import path from "node:path";
import sharp from "sharp";
import { images } from "@/content/site";
import { projectPreview } from "@/lib/projectPreviews";

// Emit the card sizes at build time. The deployed site only serves files.
export const dynamic = "force-static";
export const dynamicParams = false;

const previews = new Map(
  Object.entries(images)
    .filter(([source]) => source.startsWith("./screenshots/"))
    .map(([source, image]) => {
      const { file, width } = projectPreview(image);
      return [file, { source, width }] as const;
    }),
);

export function generateStaticParams() {
  return Array.from(previews.keys(), (file) => ({ file }));
}

export async function GET(_request: Request, { params }: RouteContext<"/previews/[file]">) {
  const { file } = await params;
  const preview = previews.get(file);
  if (!preview) return new Response(null, { status: 404 });

  const data = await sharp(path.join(process.cwd(), "src/content", preview.source))
    .resize(preview.width)
    .webp({ quality: 92, smartSubsample: true, effort: 5 })
    .toBuffer();
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/webp" } });
}
