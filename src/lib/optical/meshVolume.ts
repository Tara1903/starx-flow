import { Box3, Ray, Triangle, Vector3, type BufferGeometry } from "three";
import type { OpticalVolume } from "./materials";

const distanceRange = 0.45;

/** Bake a small signed-distance field from a watertight static triangle mesh. */
export function bakeOpticalVolume(geometry: BufferGeometry, resolution = 28): OpticalVolume {
  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const vertices = index?.count ?? position?.count ?? 0;
  if (!position || vertices < 12 || vertices % 3 || vertices > 1536) {
    throw new Error("Optical volume requires a closed mesh with 4–512 triangles.");
  }
  if (!Number.isInteger(resolution) || resolution < 16 || resolution > 32) {
    throw new Error("Optical volume resolution must be an integer from 16 to 32.");
  }
  const bounds = new Box3();
  const vertex = new Vector3();
  for (let i = 0; i < position.count; i++) bounds.expandByPoint(vertex.fromBufferAttribute(position, i));
  const size = bounds.getSize(new Vector3());
  if (Math.min(size.x, size.y, size.z) < 1e-4) throw new Error("Optical volume requires a three-dimensional mesh.");
  const center = bounds.getCenter(new Vector3());
  const scale = 1.70 / Math.max(size.x, size.y, size.z);
  const point = (i: number) => new Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).sub(center).multiplyScalar(scale);
  const triangles: Triangle[] = [];
  for (let i = 0; i < vertices; i += 3) triangles.push(new Triangle(point(i), point(i + 1), point(i + 2)));
  const ray = new Ray(vertex, new Vector3(1, 0.237518, 0.09271).normalize());
  const closest = new Vector3();
  const intersection = new Vector3();
  const data = new Uint8Array(resolution ** 3);
  const coordinate = (sample: number) => 2 * (sample + 0.5) / resolution - 1;

  let offset = 0;
  for (let z = 0; z < resolution; z++) {
    for (let y = 0; y < resolution; y++) {
      for (let x = 0; x < resolution; x++) {
        vertex.set(coordinate(x), coordinate(y), coordinate(z));
        let nearest = distanceRange * distanceRange;
        let crossings = 0;
        for (const triangle of triangles) {
          triangle.closestPointToPoint(vertex, closest);
          nearest = Math.min(nearest, vertex.distanceToSquared(closest));
          if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, intersection)) crossings++;
        }
        const distance = Math.sqrt(nearest) * (crossings % 2 === 0 ? 1 : -1);
        data[offset++] = Math.round(255 * (0.5 + distance / (2 * distanceRange)));
      }
    }
  }
  return { data, resolution, distanceRange };
}
