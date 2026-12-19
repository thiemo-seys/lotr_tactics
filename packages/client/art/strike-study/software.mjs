import { Color, Triangle, Vector3 } from 'three';

export function softwareStage(canvas, scene, camera) {
  const ctx = canvas.getContext('2d');
  const meshes = [];
  const lights = [];
  let sky;
  scene.traverse(part => {
    if (part.isMesh) {
      const vertices = Array.from({ length: part.geometry.attributes.position.count }, () => new Vector3());
      meshes.push({ part, vertices, projected: vertices.map(() => new Vector3()) });
    }
    if (part.isDirectionalLight) lights.push({ direction: part.position.clone().normalize(), color: part.color.clone().multiplyScalar(part.intensity) });
    if (part.isHemisphereLight) sky = part;
  });
  const normal = new Vector3();
  const color = new Color();
  const shadow = new Vector3();
  const diffuse = new Color();
  let image, depth;

  function project(v, out) {
    out.copy(v).project(camera);
    out.x = (1 + out.x) * image.width / 2;
    out.y = (1 - out.y) * image.height / 2;
  }

  function triangle(a, b, c, shade) {
    const { width, height, data } = image;
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    const area = bx * cy - by * cx;
    if (area >= -0.001) return;
    const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)));
    const x1 = Math.min(width - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
    const y1 = Math.min(height - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = ((x - a.x) * cy - (y - a.y) * cx) / area;
        const v = ((y - a.y) * bx - (x - a.x) * by) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = a.z + u * (b.z - a.z) + v * (c.z - a.z);
        const pixel = y * width + x;
        if (z >= depth[pixel]) continue;
        depth[pixel] = z;
        const i = pixel * 4;
        data[i] = shade.r * 255;
        data[i + 1] = shade.g * 255;
        data[i + 2] = shade.b * 255;
        data[i + 3] = 255;
      }
    }
  }

  function draw(part, vertices, projected, cast) {
    const { index } = part.geometry;
    const sun = lights[0].direction;
    for (let i = 0; i < vertices.length; i++) {
      const vertex = vertices[i];
      if (cast) {
        shadow.copy(vertex).addScaledVector(sun, -vertex.y / sun.y);
        shadow.y = 0.001;
        project(shadow, projected[i]);
      } else {
        part.getVertexPosition(i, vertex).applyMatrix4(part.matrixWorld);
        project(vertex, projected[i]);
      }
    }
    const count = index ? index.count : vertices.length;
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      if (cast) {
        color.setRGB(0.23, 0.22, 0.19);
      } else {
        Triangle.getNormal(vertices[a], vertices[b], vertices[c], normal);
        color.copy(sky.groundColor).lerp(sky.color, 0.5 + 0.5 * normal.y).multiplyScalar(sky.intensity);
        for (const light of lights) color.add(diffuse.copy(light.color).multiplyScalar(Math.max(0, normal.dot(light.direction))));
        color.multiply(part.material.color).multiplyScalar(1 / Math.PI).convertLinearToSRGB();
      }
      triangle(projected[a], projected[b], projected[c], color);
    }
  }

  return (w, h) => {
    if (!image || canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      image = ctx.createImageData(w, h);
      depth = new Float32Array(w * h);
    }
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    image.data.fill(0);
    depth.fill(Infinity);
    for (const { part, vertices, projected } of meshes) {
      draw(part, vertices, projected, false);
      if (part.castShadow) draw(part, vertices, projected, true);
    }
    ctx.putImageData(image, 0, 0);
  };
}
