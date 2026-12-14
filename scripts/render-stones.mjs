// Orthographic renders of Poly Haven's Rock Moss Set 01 (CC0).
// https://polyhaven.com/a/rock_moss_set_01
// Download the 4K glTF, .bin, diffuse and OpenGL normal JPGs into one folder.
// node scripts/render-stones.mjs <path-to-gltf> && node scripts/build-shore-variants.cjs
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import sharp from "sharp";

const file = process.argv[2];
const model = JSON.parse(readFileSync(file, "utf8"));
const sibling = uri => join(dirname(file), basename(uri));
const bin = readFileSync(sibling(model.buffers[0].uri));
function attribute(id) {
  const a = model.accessors[id];
  const view = model.bufferViews[a.bufferView];
  const Type = a.componentType === 5123 ? Uint16Array : Float32Array;
  return new Type(bin.buffer, bin.byteOffset + view.byteOffset, view.byteLength / Type.BYTES_PER_ELEMENT);
}

function texture(name) {
  const src = model.images.find(image => image.name.endsWith(name));
  return sharp(sibling(src.uri)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
}
const { data: color, info } = await texture("_diff");
const { data: normal } = await texture("_nor_gl");
const heights = [];

// Rotate about glTF's vertical Y axis BEFORE lighting. The camera always
// looks down -Y, with +X right and +Z down on the page.
async function render(mesh, degrees, size, path) {
  const { attributes, indices } = model.meshes[mesh].primitives[0];
  const positions = attribute(attributes.POSITION);
  const normals = attribute(attributes.NORMAL);
  const uv = attribute(attributes.TEXCOORD_0);
  const faces = attribute(indices);
  const c = Math.cos(degrees * Math.PI / 180), s = Math.sin(degrees * Math.PI / 180);
  function rotate(values) {
    return Array.from({ length: values.length / 3 }, (_, i) => {
      const [x, h, y] = values.subarray(3 * i, 3 * i + 3);
      return { x: c * x - s * y, y: s * x + c * y, h };
    });
  }
  const points = rotate(positions);
  const ns = rotate(normals);
  const min = axis => Math.min(...points.map(p => p[axis]));
  const max = axis => Math.max(...points.map(p => p[axis]));
  const left = min("x"), top = min("y"), bottom = min("h");
  const width = size * 2, scale = (width - 2) / (max("x") - left);
  const height = 2 * Math.ceil((max("y") - top) * scale / 2 + 1);
  const relief = (max("h") - bottom) * scale;
  for (const p of points) {
    p.x = (p.x - left) * scale + 1;
    p.y = (p.y - top) * scale + 1;
    p.h = (p.h - bottom) * scale;
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  const depth = new Float32Array(width * height).fill(-1);

  for (let t = 0; t < faces.length; t += 3) {
    const [i, j, k] = faces.subarray(t, t + 3);
    const a = points[i], b = points[j], d = points[k];
    const x1 = b.x - a.x, y1 = b.y - a.y, h1 = b.h - a.h;
    const x2 = d.x - a.x, y2 = d.y - a.y, h2 = d.h - a.h;
    const area = x1 * y2 - y1 * x2;
    if (Math.abs(area) < 1e-8) continue;
    const u = uv[2*i], v = uv[2*i+1];
    const du = uv[2*j] - u, dv = uv[2*j+1] - v;
    const eu = uv[2*k] - u, ev = uv[2*k+1] - v;
    // Tangent frame from the triangle UVs, for the scanned normal map.
    const sign = Math.sign(du * ev - dv * eu);
    function unit(x, y, h) {
      const length = Math.hypot(x, y, h) || 1;
      return [sign*x/length, sign*y/length, sign*h/length];
    }
    const [tx, ty, th] = unit(ev*x1 - dv*x2, ev*y1 - dv*y2, ev*h1 - dv*h2);
    const [bx, by, bh] = unit(du*x2 - eu*x1, du*y2 - eu*y1, du*h2 - eu*h1);
    const endY = Math.max(a.y,b.y,d.y), endX = Math.max(a.x,b.x,d.x);
    for (let y = Math.ceil(Math.min(a.y,b.y,d.y)); y <= endY; y++) {
      for (let x = Math.ceil(Math.min(a.x,b.x,d.x)); x <= endX; x++) {
        const f = ((x-a.x)*y2 - (y-a.y)*x2) / area;
        const g = ((y-a.y)*x1 - (x-a.x)*y1) / area;
        const e = 1-f-g;
        const p = y * width + x;
        const h = a.h + f*h1 + g*h2;
        if (e < 0 || f < 0 || g < 0 || h <= depth[p]) continue;
        depth[p] = h;
        const sx = Math.floor((u + f*du + g*eu) * info.width);
        const sy = Math.floor((v + f*dv + g*ev) * info.height);
        const sample = 3 * (sy * info.width + sx);
        const r = (normal[sample] - 127.5) / 127.5, green = (normal[sample+1] - 127.5) / 127.5;
        const blue = (normal[sample+2] - 127.5) / 127.5;
        const nx = (ns[i].x*e + ns[j].x*f + ns[k].x*g)*blue + r*tx + green*bx;
        const ny = (ns[i].y*e + ns[j].y*f + ns[k].y*g)*blue + r*ty + green*by;
        const nh = (ns[i].h*e + ns[j].h*f + ns[k].h*g)*blue + r*th + green*bh;
        // Match AWAY in sand.ts. Skylight falls off towards buried edges.
        const sun = Math.max(0, .8*nh - .6*(.48*nx + .877*ny));
        const light = Math.sqrt(.1 + .21*h/relief + 1.22*sun);
        // Keep the lichen's variation while cooling the iron-brown stone.
        const red = color[sample], mid = color[sample+1], low = color[sample+2];
        const luma = .3*red + .6*mid + .1*low;
        const moss = Math.min(1, Math.max(0, (mid-low - 1.1*(red-mid) - 6) / 19));
        pixels[p*4] = luma * light * (.94 + .06*moss);
        pixels[p*4+1] = luma * light * (.96 + .20*moss);
        pixels[p*4+2] = luma * light * (.96 - .42*moss);
        pixels[p*4 + 3] = 255;
      }
    }
  }

  await sharp(pixels, { raw: { width, height, channels: 4 } }).resize(size)
    .webp({ quality: 91, smartSubsample: true }).toFile(path);
  if (!path.startsWith("public/shore/")) {
    // One grey tile per stone. White is one image width above the sand.
    // Bury the base of each scan so the stones sit in the bed.
    const data = Uint8ClampedArray.from(depth, h => 255 * (h - .32 * relief) / width);
    heights.push(await sharp(data, { raw: { width, height, channels: 1 } })
      .resize(256, 256, { fit: "fill" }).greyscale().raw().toBuffer());
  }
  console.log(path, size, height/2, "relief/width", (relief/width).toFixed(2));
}

const bank = [ [2, 20], [3, -15], [4, 76], [1, 87], [5, -63], [0, -72] ];
for (const [i, [mesh, angle]] of bank.entries()) {
  await render(mesh, angle, i === 2 ? 850 : 600, 'public/shore/shore-boulder-' + 'abcdef'[i] + '.webp');
}
await render(3, 144, 800, "public/stones/stone-1.webp");
await render(0, 106, 520, "public/stones/stone-2.webp");
await render(2, -105, 280, "public/garden/pebble.webp");
await sharp(Buffer.concat(heights), { raw: { width: 256, height: 256 * heights.length, channels: 1 } })
  .webp({ lossless: true }).toFile("public/stones/heights.webp");
