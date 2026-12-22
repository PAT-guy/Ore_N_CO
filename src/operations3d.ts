import { quarryTerrain } from './quarry-terrain';
import { excavationProgress } from './excavation-progress';
import { facilityModel } from './facility-models';
import { FACILITIES, SIZES, traceLink, type Link, type Facility, type SiteLayout, type NetworkKind } from './site-layout';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BX, BY, BZ, NBX, NBY, NBZ, bidx } from './blocks';
import { CELL_M, NX, NY, idx, type World } from './geology/engine';
import { Rock, ROCK_INFO } from './geology/rocks';
import type { Hole } from './drill';
import { JOBS, type Worker, type Workforce } from './quarry-workers';

export function showOperations3d(
  host: HTMLElement, world: World, holes: Hole[], shell: Uint8Array | null,
  /** hauteur de talus autorisée le long des pistes, en mètres */
  earthwork = 0,
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  host.style.position = 'relative';
  const hud = document.createElement('div');
  hud.innerHTML = `
    <div class="ops3d-scale"><span class="ops3d-scale-bar"></span><span class="ops3d-scale-label"></span></div>
    <div class="ops3d-compass" aria-hidden="true"><div class="ops3d-needle"><svg viewBox="0 0 24 24"><path d="M12 2 L16 13 L12 10 L8 13 Z" fill="#e4452f"/><path d="M12 22 L16 13 L12 16 L8 13 Z" fill="#e8e3d8"/></svg></div><b>N</b></div>`;
  host.replaceChildren(renderer.domElement, hud);
  const scaleBar = hud.querySelector<HTMLElement>('.ops3d-scale-bar')!;
  const scaleLabel = hud.querySelector<HTMLElement>('.ops3d-scale-label')!;
  const compass = hud.querySelector<HTMLElement>('.ops3d-needle')!;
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

  const { natural, corner, height } = quarryTerrain(world.topZ);

  let excavated = new Map<number, number>();
  let landscaped = new Set<number>();
  let terrainMode: 'initial' | 'project' | 'progress' = 'initial';
  const exposedRocks = new Set<number>();
  const rockColors = ROCK_INFO.map(rock => new THREE.Color().setRGB(
    rock.color[0] / 255, rock.color[1] / 255, rock.color[2] / 255, THREE.SRGBColorSpace));
  function terrain() {
    exposedRocks.clear();
    const positions: number[] = [];
    const colors: number[] = [];
    const floor = (x: number, y: number) => terrainMode === 'progress'
      ? excavated.get(y * NX + x) ?? Infinity
      : terrainMode === 'project'
        ? planned.get(Math.floor(y / BY) * NBX + Math.floor(x / BX)) ?? Infinity : Infinity;
    const point = (x: number, y: number, ceiling: number) =>
      [x * CELL_M, Math.min(corner(x, y), ceiling), y * CELL_M];
    const excavation = new THREE.Color(terrainMode === 'progress' ? '#c5905d' : '#a49a87');
    const recovered = new THREE.Color('#738c48');
    const quad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) => {
      for (const p of [a, b, d, b, c, d]) { positions.push(...p); colors.push(color.r, color.g, color.b); }
    };
    const exposedColor = (x: number, y: number, k: number) => {
      const rock = k >= 0 ? world.rock[idx(x, y, k)] : Rock.Air;
      if (!rock) return excavation;
      exposedRocks.add(rock);
      return rockColors[rock];
    };
    const wall = (a: number[], b: number[], c: number[], d: number[], x: number, y: number) => {
      const low = Math.min(a[1], b[1], c[1], d[1]);
      const high = Math.max(a[1], b[1], c[1], d[1]);
      const at = (p: number[], q: number[], z: number) =>
        [p[0], Math.max(Math.min(p[1], q[1]), Math.min(z, Math.max(p[1], q[1]))), p[2]];
      for (let k = Math.floor(low / CELL_M); k * CELL_M < high; k++) {
        const bottom = k * CELL_M, top = bottom + CELL_M;
        quad(at(a, d, bottom), at(b, c, bottom), at(b, c, top), at(a, d, top), exposedColor(x, y, k));
      }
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
      const restored = terrainMode === 'progress' && landscaped.has(Math.floor(y / BY) * NBX + Math.floor(x / BX));
      quad(a, b, c, d, z < natural(x, y) ? restored ? recovered : exposedColor(x, y, Math.ceil(z / CELL_M) - 1) : color);
      if (x + 1 < NX && z !== floor(x + 1, y)) {
        const neighbor = floor(x + 1, y);
        wall(d, c, point(x + 1, y + 1, neighbor), point(x + 1, y, neighbor), z < neighbor ? x : x + 1, y);
      }
      if (y + 1 < NY && z !== floor(x, y + 1)) {
        const neighbor = floor(x, y + 1);
        wall(b, c, point(x + 1, y + 1, neighbor), point(x, y + 1, neighbor), x, z < neighbor ? y : y + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  const ground = new THREE.Mesh(terrain(), new THREE.MeshStandardMaterial({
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
  const layoutGroup = new THREE.Group();
  const flowGroup = new THREE.Group();
  const equipment = new Map<number, THREE.Group>();
  const sectorMarker = new THREE.Mesh(new THREE.RingGeometry(16, 20, 32),
    new THREE.MeshBasicMaterial({ color: '#ffc34c', side: THREE.DoubleSide, depthTest: false }));
  sectorMarker.rotation.x = -Math.PI / 2;
  sectorMarker.visible = false;
  sectorMarker.renderOrder = 4;
  scene.add(sectorMarker);
  function beaconTexture(fill: string) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const cx = c.getContext('2d')!;
    cx.beginPath(); cx.arc(32, 32, 24, 0, Math.PI * 2);
    cx.fillStyle = fill; cx.fill();
    cx.lineWidth = 5; cx.strokeStyle = '#17120d'; cx.stroke();
    return new THREE.CanvasTexture(c);
  }
  const beacons = { base: beaconTexture('#e8d7b0'), selected: beaconTexture('#ffb841') };
  const networks = { road: new THREE.Group(), belt: new THREE.Group(), pipe: new THREE.Group() };
  scene.add(layoutGroup);
  const workersGroup = new THREE.Group();
  scene.add(workersGroup);
  let workers: { mesh: THREE.Group; base: THREE.Vector3; clearance: number; phase: number }[] = [];
  let workerLoopId: number | undefined;
  function disposeWorkers() {
    workersGroup.traverse(object => {
      if (object instanceof THREE.Mesh) { object.geometry.dispose(); (object.material as THREE.Material).dispose(); }
    });
    workersGroup.clear();
    workers = [];
  }
  function workerModel(): THREE.Group {
    const group = new THREE.Group();
    // transparent + renderOrder : dessinés après les pastilles des installations, qui sinon les recouvrent
    const part = (geometry: THREE.BufferGeometry, color: string, y: number) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .35, transparent: true }));
      mesh.position.y = y;
      mesh.renderOrder = 5;
      group.add(mesh);
    };
    part(new THREE.CylinderGeometry(1.3, 1.1, 3.6, 8), '#26344d', 1.8);
    part(new THREE.CylinderGeometry(1.5, 1.8, 3.8, 8), '#ff7a1a', 5.4);
    part(new THREE.SphereGeometry(1.3, 10, 8), '#f0c9a0', 8.2);
    part(new THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#ffe14a', 8.5);
    return group;
  }
  const WORKER_PX = 34, WORKER_HEIGHT = 10;
  /** Taille minimale à l'écran : de loin, un personnage à l'échelle serait invisible. */
  function placeWorkers(t: number) {
    const viewHeight = renderer.domElement.clientHeight || 1;
    const perPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / viewHeight;
    for (const w of workers) {
      const scale = Math.max(1, WORKER_PX * perPixel * camera.position.distanceTo(w.base) / WORKER_HEIGHT);
      const angle = t * .35 + w.phase, radius = Math.max(w.clearance, 7 * scale);
      const x = THREE.MathUtils.clamp(w.base.x + Math.sin(angle) * radius, 0, (NX - 1) * CELL_M);
      const z = THREE.MathUtils.clamp(w.base.z + Math.cos(angle) * radius, 0, (NY - 1) * CELL_M);
      w.mesh.scale.setScalar(scale);
      w.mesh.position.set(x, height(x, z) + Math.abs(Math.sin(t * 5 + w.phase)) * .5 * scale, z);
    }
  }
  function stopWorkerLoop() {
    if (workerLoopId !== undefined) cancelAnimationFrame(workerLoopId);
    workerLoopId = undefined;
  }
  function startWorkerLoop() {
    const tick = () => {
      placeWorkers(performance.now() / 1000);
      renderer.render(scene, camera);
      workerLoopId = requestAnimationFrame(tick);
    };
    workerLoopId = requestAnimationFrame(tick);
  }
  function renderWorkers(layout: SiteLayout, hired: Workforce) {
    disposeWorkers();
    for (const job of JOBS) {
      const worker: Worker | undefined = hired[job.id];
      if (!worker) continue;
      // sans installation dédiée, la personne se tient près de la première installation du site
      const facility = layout.facilities.find(f => f.kind === job.facility) ?? layout.facilities[0];
      if (!facility) continue;
      const mesh = workerModel();
      const base = new THREE.Vector3(facility.x, height(facility.x, facility.z), facility.z);
      mesh.position.copy(base);
      workersGroup.add(mesh);
      workers.push({ mesh, base, clearance: FACILITIES[facility.kind].radius * SIZES[facility.size] + 4, phase: workers.length * 1.3 });
    }
    stopWorkerLoop();
    if (workers.length) startWorkerLoop(); else draw();
  }
  const disposeLayout = () => {
    layoutGroup.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      } else if (object instanceof THREE.Sprite) {
        object.material.dispose(); // la texture est partagée (beacons.*) et ne se dispose pas ici
      }
    });
    flowGroup.clear();
    Object.values(networks).forEach(group => group.clear());
    layoutGroup.clear();
    equipment.clear();
  };
  const SCALE_STEPS = [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  function metersToPixels(m: number) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width) return 0;
    const a = controls.target.clone().project(camera);
    const b = controls.target.clone().add(new THREE.Vector3(m, 0, 0)).project(camera);
    return Math.abs(b.x - a.x) * rect.width / 2;
  }
  function updateHud() {
    const fit = [...SCALE_STEPS].reverse().find((m) => metersToPixels(m) <= 150) ?? SCALE_STEPS[0];
    const px = metersToPixels(fit);
    scaleBar.style.width = `${Math.max(2, px)}px`;
    scaleLabel.textContent = fit >= 1000 ? `${fit / 1000} km` : `${fit} m`;
    const north = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion.clone().invert());
    compass.style.transform = `rotate(${Math.atan2(north.x, north.y) * 180 / Math.PI}deg)`;
  }
  const draw = () => { renderer.render(scene, camera); updateHud(); };
  function renderLayout(layout: SiteLayout, selected: number, draft?: Link, stocks?: Readonly<Record<number, number>>, activeRoads?: ReadonlySet<Link>) {
    disposeLayout();
    const material = (color: string) => new THREE.MeshStandardMaterial({ color });
    for (const f of layout.facilities) {
      const group = facilityModel(f, f.id === selected);
      group.position.set(f.x, height(f.x, f.z), f.z);
      group.scale.setScalar(SIZES[f.size]);
      layoutGroup.add(group);
      equipment.set(f.id, group);
      const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
        map: f.id === selected ? beacons.selected : beacons.base, depthTest: false, sizeAttenuation: false,
      }));
      beacon.scale.set(.05, .05, 1);
      beacon.position.set(f.x, height(f.x, f.z) + 32 * SIZES[f.size], f.z);
      beacon.renderOrder = 4;
      layoutGroup.add(beacon);
      const tonnes = stocks?.[f.id] ?? 0;
      if (tonnes > 0 && f.kind === 'stock') {
        const pile = new THREE.Mesh(new THREE.ConeGeometry(8, Math.min(20, 3 + Math.sqrt(tonnes) / 2), 7), material('#ba8f55'));
        pile.position.set(6, 8, 3);
        group.add(pile);
      }
    }
    layoutGroup.add(...Object.values(networks));
    for (const link of layout.links) {
      const start = layout.facilities.find(f => f.id === link.from)!;
      const end = layout.facilities.find(f => f.id === link.to)!;
      const { points: profile } = traceLink(link, start, end, height, link.kind === 'road' ? earthwork : 0);
      if (profile.length < 2) continue;
      const points = profile.map(({ x, y, z }) => new THREE.Vector3(x, y + (link.kind === 'belt' ? 8 : 3), z));
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
      const connected = link.from === selected || link.to === selected;
      const active = activeRoads?.has(link);
      (link === draft ? layoutGroup : networks[link.kind]).add(new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 2, link.kind === 'road' ? 3 : 1.4, 5),
        material(link === draft || connected ? '#ffb841' : active ? '#74d4ac' : link.kind === 'road' ? '#e4bc83' : link.kind === 'belt' ? '#313e47' : '#32b5c6')));
    }
    layoutGroup.add(flowGroup);
    const outletColors = { product: '#f0d26c', passing: '#75d9bb', oversize: '#d098ef' };
    const byId = new Map(layout.facilities.map(f => [f.id, f]));
    for (const link of layout.process?.links ?? []) {
      const start = byId.get(link.from), end = byId.get(link.to);
      if (!start || !end) continue;
      const { points } = traceLink({ ...link, kind: 'belt' }, start, end, height);
      if (points.length < 2) continue;
      const path = new THREE.CurvePath<THREE.Vector3>();
      const nodes = points.map(({ x, y, z }) => new THREE.Vector3(x, y + 14, z));
      for (let i = 1; i < nodes.length; i++) path.add(new THREE.LineCurve3(nodes[i - 1], nodes[i]));
      const color = link.from === selected || link.to === selected ? '#ffb841' : outletColors[link.outlet];
      flowGroup.add(new THREE.Mesh(new THREE.TubeGeometry(path, nodes.length * 2, 1.5, 5), material(color)));
      const marker = new THREE.Mesh(new THREE.ConeGeometry(3.3, 10, 5), material(color));
      marker.position.copy(path.getPointAt(.72));
      marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), path.getTangentAt(.72));
      flowGroup.add(marker);
    }
    for (const point of draft?.via ?? []) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), material('#ffb841'));
      pin.position.set(point.x, height(point.x, point.z) + 10, point.z);
      layoutGroup.add(pin);
    }
    draw();
  }
  function focus(pit: boolean) {
    let x = NX * CELL_M / 2, z = NY * CELL_M / 2, distance = 1150;
    const progress = terrainMode === 'progress';
    const target = progress ? excavated : planned;
    if (pit && target.size) {
      const rowWidth = progress ? NX : NBX;
      const cellWidth = CELL_M * (progress ? 1 : BX);
      const cellDepth = CELL_M * (progress ? 1 : BY);
      let minX = Infinity, minZ = Infinity, maxX = 0, maxZ = 0;
      for (const id of target.keys()) {
        const i = id % rowWidth, j = Math.floor(id / rowWidth);
        minX = Math.min(minX, i); maxX = Math.max(maxX, i);
        minZ = Math.min(minZ, j); maxZ = Math.max(maxZ, j);
      }
      x = (minX + maxX + 1) * cellWidth / 2;
      z = (minZ + maxZ + 1) * cellDepth / 2;
      distance = Math.max(170, (maxX - minX + 1) * cellWidth, (maxZ - minZ + 1) * cellDepth);
    }
    const altitude = world.topZ[Math.min(NY - 1, Math.floor(z / CELL_M)) * NX + Math.min(NX - 1, Math.floor(x / CELL_M))] * CELL_M;
    controls.target.set(x, altitude, z);
    camera.position.copy(controls.target).add(new THREE.Vector3(.55, .88, .8).multiplyScalar(distance));
    controls.update();
    draw();
  }
  /** Bascule la caméra à la verticale du point visé, nord en haut, pour comparer avec le plan. */
  function topView() {
    const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, camera.position.distanceTo(controls.target)));
    camera.position.set(controls.target.x, controls.target.y + distance, controls.target.z + .001);
    controls.update();
    draw();
  }
  controls.addEventListener('change', draw);
  controls.listenToKeyEvents(renderer.domElement);
  renderer.domElement.tabIndex = 0;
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
  function pointerRay(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2), camera);
    return ray;
  }
  return {
    canvas: renderer.domElement,
    inspect(facility: Facility) {
      const direction = camera.position.clone().sub(controls.target).normalize();
      controls.target.set(facility.x, height(facility.x, facility.z) + 6, facility.z);
      camera.position.copy(controls.target).addScaledVector(direction, 110 * SIZES[facility.size]);
      controls.update();
      draw();
    },
    renderLayout,
    renderWorkers,
    facilityAt(event: PointerEvent) {
      const hit = pointerRay(event).intersectObjects([...equipment.values()], true)[0];
      if (!hit) return;
      for (const [id, group] of equipment) if (group.children.includes(hit.object)) return id;
    },
    markSector(point?: { x: number; z: number }, center = false) {
      sectorMarker.visible = Boolean(point);
      if (point) {
        const y = height(point.x, point.z);
        sectorMarker.position.set(point.x, y + 3, point.z);
        if (center) {
          const direction = camera.position.clone().sub(controls.target).normalize();
          controls.target.set(point.x, y, point.z);
          camera.position.copy(controls.target).addScaledVector(direction, 230);
          controls.update();
        }
      }
      draw();
    },
    linkProfile(layout: SiteLayout, link: Link) {
      const start = layout.facilities.find(f => f.id === link.from);
      const end = layout.facilities.find(f => f.id === link.to);
      return start && end ? traceLink(link, start, end, height, link.kind === 'road' ? earthwork : 0) : undefined;
    },
    exposedSample(x: number, z: number) {
      if (terrainMode !== 'progress') return;
      const i = Math.floor(x / CELL_M), j = Math.floor(z / CELL_M);
      if (landscaped.has(Math.floor(j / BY) * NBX + Math.floor(i / BX))) return;
      const floor = excavated.get(j * NX + i);
      if (floor === undefined || floor <= 0) return;
      const k = Math.ceil(floor / CELL_M) - 1;
      const index = idx(i, j, k);
      const rock = ROCK_INFO[world.rock[index]];
      if (!rock || !world.rock[index]) return;
      return { x: i * CELL_M, z: j * CELL_M, altitude: floor, rock: rock.name,
        value: world.grade[0][index] / 255,
        block: bidx(Math.floor(i / BX), Math.floor(j / BY), Math.floor(k / BZ)) };
    },
    groundPoint(event: PointerEvent) {
      return pointerRay(event).intersectObject(ground)[0]?.point;
    },
    placementError(f: Facility, layout: SiteLayout) {
      const radius = FACILITIES[f.kind].radius * SIZES[f.size];
      if (f.x - radius < 0 || f.z - radius < 0 || f.x + radius >= NX * CELL_M || f.z + radius >= NY * CELL_M)
        return 'L’installation dépasse la limite de la concession.';
      if (layout.facilities.some(other => other.id !== f.id &&
        Math.hypot(other.x - f.x, other.z - f.z) < radius + FACILITIES[other.kind].radius * SIZES[other.size]))
        return 'L’emprise chevauche une installation.';
      for (let z = f.z - radius; z <= f.z + radius + CELL_M; z += CELL_M) {
        for (let x = f.x - radius; x <= f.x + radius + CELL_M; x += CELL_M) {
          const i = Math.floor(Math.min(x, f.x + radius) / CELL_M);
          const j = Math.floor(Math.min(z, f.z + radius) / CELL_M);
          if (excavated.has(j * NX + i)) return 'L’emprise recoupe une zone décapée.';
          if (planned.has(Math.floor(j / BY) * NBX + Math.floor(i / BX))) return 'L’emprise recoupe la fosse projetée.';
          if (world.river[j * NX + i] >= 100) return 'L’emprise recoupe un cours d’eau.';
        }
      }
      return '';
    },
    columns: planned.size,
    exposedLithologies: () => [...exposedRocks].sort((a, b) => a - b).map(rock => ROCK_INFO[rock]),
    focus,
    topView,
    setTerrain(mode: typeof terrainMode) {
      terrainMode = mode;
      ground.geometry.dispose();
      ground.geometry = terrain();
      draw();
    },
    setExcavation(removed: Readonly<Record<number, number>>, restored: readonly number[] = []) {
      landscaped = new Set(restored);
      excavated = excavationProgress(world.topZ, removed);
      if (terrainMode === 'progress') {
        ground.geometry.dispose();
        ground.geometry = terrain();
        draw();
      }
      return excavated.size > 0;
    },
    filterNetwork(filter: NetworkKind | '') {
      for (const kind of Object.keys(networks) as NetworkKind[]) networks[kind].visible = !filter || kind === filter;
      draw();
    },
    showFlow(active: boolean) { flowGroup.visible = active; draw(); },
    showTraces(active: boolean) { traces.visible = active; draw(); },
    dispose() {
      observer.disconnect();
      stopWorkerLoop();
      disposeWorkers();
      disposeLayout();
      controls.dispose();
      ground.geometry.dispose(); ground.material.dispose();
      sectorMarker.geometry.dispose(); sectorMarker.material.dispose();
      traceGeometry.dispose(); traces.material.dispose();
      collars.geometry.dispose(); collars.material.dispose(); collars.dispose();
      beacons.base.dispose(); beacons.selected.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
    },
  };
}
