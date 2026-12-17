import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BX, BY, BZ, NBX, NBY, NBZ, bidx } from './blocks';
import { CELL_M, NX, NY, idx, type World } from './geology/engine';
import { ROCK_INFO } from './geology/rocks';
import type { Hole } from './drill';

export function showOperations3d(
  host: HTMLElement, world: World, holes: Hole[], shell: Uint8Array | null,
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  host.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#aebfba');
  const camera = new THREE.PerspectiveCamera(42, 1, 5, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2.12;
  controls.minDistance = 70;
  controls.maxDistance = 3200;
  const sun = new THREE.DirectionalLight('#fff0d3', 2);
  sun.position.set(-600, 1100, 360);
  scene.add(sun, new THREE.HemisphereLight('#e9f8ff', '#827464', 1.6));
  const planned = new Map<number, number>();
  if (shell) for (let k = 0; k < NBZ; k++) {
    for (let j = 0; j < NBY; j++) for (let i = 0; i < NBX; i++) {
      const col = j * NBX + i;
      if (shell[bidx(i, j, k)] && !planned.has(col)) planned.set(col, k * BZ * CELL_M);
    }
  }

  function terrain(preview: boolean) {
    const positions: number[] = [];
    const colors: number[] = [];
    const natural = (x: number, y: number) => {
      const a = Math.min(NX - 1, Math.max(0, x));
      const b = Math.min(NY - 1, Math.max(0, y));
      return (world.topZ[b * NX + a] + 1) * CELL_M;
    };
    const corner = (x: number, y: number) =>
      (natural(x, y) + natural(x - 1, y) + natural(x, y - 1) + natural(x - 1, y - 1)) / 4;
    const floor = (x: number, y: number) => preview
      ? planned.get(Math.floor(y / BY) * NBX + Math.floor(x / BX)) ?? Infinity : Infinity;
    const point = (x: number, y: number, ceiling: number) =>
      [x * CELL_M, Math.min(corner(x, y), ceiling), y * CELL_M];
    const excavation = new THREE.Color('#a49a87');
    const quad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) => {
      for (const p of [a, b, d, b, c, d]) { positions.push(...p); colors.push(color.r, color.g, color.b); }
    };
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const z = floor(x, y);
      const a = point(x, y, z), b = point(x, y + 1, z);
      const c = point(x + 1, y + 1, z), d = point(x + 1, y, z);
      const rock = ROCK_INFO[world.rock[idx(x, y, world.topZ[y * NX + x])]];
      const color = new THREE.Color();
      color.setRGB(...rock.color.map(value => value / 255) as [number, number, number], THREE.SRGBColorSpace);
      if (world.river[y * NX + x] >= 100) color.lerp(new THREE.Color('#427e8c'), .6);
      if (world.veg[y * NX + x] > 0) color.lerp(new THREE.Color('#657942'), world.veg[y * NX + x] / 510);
      quad(a, b, c, d, z < natural(x, y) ? excavation : color);
      if (x + 1 < NX && z !== floor(x + 1, y)) {
        const neighbor = floor(x + 1, y);
        quad(d, c, point(x + 1, y + 1, neighbor), point(x + 1, y, neighbor), excavation);
      }
      if (y + 1 < NY && z !== floor(x, y + 1)) {
        const neighbor = floor(x, y + 1);
        quad(b, c, point(x + 1, y + 1, neighbor), point(x, y + 1, neighbor), excavation);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  const ground = new THREE.Mesh(terrain(false), new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide,
  }));
  scene.add(ground);
  const collars = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(4, 7, 18, 8),
    new THREE.MeshStandardMaterial({ color: '#18d3bb' }), holes.length,
  );
  const matrix = new THREE.Matrix4();
  const segments: number[] = [], sampleColors: number[] = [];
  holes.forEach((hole, index) => {
    const x = (hole.x + .5) * CELL_M, y = (hole.y + .5) * CELL_M;
    const top = (world.topZ[hole.y * NX + hole.x] + 1) * CELL_M;
    collars.setMatrixAt(index, matrix.makeTranslation(x, top + 8, y));
    let previous = [x, top, y];
    hole.rock.forEach((rock, i) => {
      const next = [hole.px[i] * CELL_M, (hole.pz[i] + .5) * CELL_M, hole.py[i] * CELL_M];
      segments.push(...previous, ...next);
      const [r, g, b] = ROCK_INFO[rock].color;
      const color = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
      sampleColors.push(color.r, color.g, color.b, color.r, color.g, color.b);
      previous = next;
    });
  });
  scene.add(collars);
  const traceGeometry = new THREE.BufferGeometry();
  traceGeometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
  traceGeometry.setAttribute('color', new THREE.Float32BufferAttribute(sampleColors, 3));
  const traces = new THREE.LineSegments(traceGeometry, new THREE.LineBasicMaterial({
    vertexColors: true, depthTest: false,
  }));
  traces.renderOrder = 2;
  traces.visible = false;
  scene.add(traces);
  const draw = () => renderer.render(scene, camera);
  function focus(pit: boolean) {
    let x = NX * CELL_M / 2, z = NY * CELL_M / 2, distance = 1150;
    if (pit && planned.size) {
      const columns = [...planned.keys()];
      const xs = columns.map(col => col % NBX), ys = columns.map(col => Math.floor(col / NBX));
      x = (Math.min(...xs) + Math.max(...xs) + 1) * BX * CELL_M / 2;
      z = (Math.min(...ys) + Math.max(...ys) + 1) * BY * CELL_M / 2;
      distance = Math.max(170, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * BX * CELL_M);
    }
    const altitude = world.topZ[Math.min(NY - 1, Math.floor(z / CELL_M)) * NX + Math.min(NX - 1, Math.floor(x / CELL_M))] * CELL_M;
    controls.target.set(x, altitude, z);
    camera.position.copy(controls.target).add(new THREE.Vector3(.55, .88, .8).multiplyScalar(distance));
    controls.update();
    draw();
  }
  controls.addEventListener('change', draw);
  const resize = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  focus(false);
  resize();
  return {
    columns: planned.size,
    focus,
    preview(active: boolean) {
      ground.geometry.dispose();
      ground.geometry = terrain(active);
      draw();
    },
    showTraces(active: boolean) { traces.visible = active; draw(); },
    dispose() {
      observer.disconnect();
      controls.dispose();
      ground.geometry.dispose(); ground.material.dispose();
      traceGeometry.dispose(); traces.material.dispose();
      collars.geometry.dispose(); collars.material.dispose(); collars.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
    },
  };
}
