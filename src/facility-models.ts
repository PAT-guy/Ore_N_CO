import * as THREE from 'three';
import { FACILITIES, type Facility } from './site-layout';

const STEEL = '#375367';
const LIGHT = '#c9d4ce';
const GOLD = '#efa82f';
const WATER = '#368e9c';

export function facilityModel(facility: Facility, selected: boolean) {
  const group = new THREE.Group();
  function part(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  const box = (w: number, h: number, d: number, y: number, color: string, x = 0, z = 0) =>
    part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  const tank = (top: number, bottom: number, h: number, y: number, color: string, x = 0, z = 0, sides = 10) =>
    part(new THREE.CylinderGeometry(top, bottom, h, sides), color, x, y, z);
  const posts = (x: number, z: number, h: number) => {
    for (const a of [-x, x]) for (const b of [-z, z]) box(1.3, h, 1.3, 1 + h / 2, STEEL, a, b);
  };
  const shed = (w: number, d: number, h: number, roof: string, x = 0, z = 0) => {
    box(w, h, d, h / 2 + 1, LIGHT, x, z);
    box(w + 2, 1.4, d + 2, h + 1.6, roof, x, z);
  };
  box(FACILITIES[facility.kind].radius * 1.4, 2, 20, 1, selected ? '#ffb841' : '#746d60');
  switch (facility.kind) {
    case 'crusher':
      posts(6, 5, 10);
      box(14, 6, 12, 10, STEEL);
      tank(9, 4, 7, 16, GOLD, 0, 0, 6);
      tank(7, 7, .5, 19.6, '#47463d');
      break;
    case 'hopper':
      posts(7, 6, 10);
      tank(10, 3, 8, 12, STEEL, 0, 0, 4).rotation.y = Math.PI / 4;
      box(12, .5, 12, 16.3, '#544738');
      box(12, 1.6, 3, 7, GOLD, 0, 7);
      break;
    case 'mill':
      box(23, 3, 12, 3, STEEL);
      tank(5.5, 5.5, 17, 8, LIGHT).rotation.z = Math.PI / 2;
      for (const x of [-5, 5]) tank(5.8, 5.8, 1.4, 8, GOLD, x).rotation.z = Math.PI / 2;
      box(5, 5, 5, 5, STEEL, 10);
      break;
    case 'screen':
      posts(8, 5, 8);
      for (const y of [10, 13, 16]) {
        box(21, 1.3, 12, y, STEEL).rotation.z = -.12;
        box(20, .5, .8, y + 1, GOLD, 0, 6).rotation.z = -.12;
      }
      break;
    case 'wash':
      shed(12, 14, 8, WATER, -8);
      box(15, 3, 13, 3, LIGHT, 7);
      box(13, .5, 11, 4.7, WATER, 7);
      tank(3, 3, 9, 10, STEEL, 7).rotation.z = Math.PI / 2;
      box(2, 2, 16, 7, GOLD, 13);
      break;
    case 'stock':
      tank(1, 11, 9, 6, '#d8bd94', 0, 0, 6);
      break;
    case 'waste':
      tank(3, 14, 7, 5, '#81736d', -3, 0, 5);
      tank(1, 8, 5, 4, '#a08a7b', 8, 2, 6);
      break;
    case 'silos':
      for (const x of [-7, 7]) {
        box(3, 10, 4, 6, STEEL, x);
        tank(5.5, 2.5, 5, 12, GOLD, x);
        tank(5.5, 5.5, 14, 21, LIGHT, x);
        tank(1.3, 5.5, 2.5, 29, STEEL, x);
      }
      box(24, 1, 3, 18, STEEL, 0, 5);
      break;
    case 'pond':
      box(21, 1, 16, 2, WATER);
      for (const z of [-8, 8]) box(23, 2.5, 2, 2.6, '#9d8a6c', 0, z);
      for (const x of [-11, 11]) box(2, 2.5, 14, 2.6, '#9d8a6c', x);
      break;
    case 'pump':
      shed(11, 12, 6, WATER, -3);
      tank(3, 3, 7, 5, '#78b6b9', 7);
      box(3, 3, 7, 3, GOLD, 7, 5);
      break;
    case 'substation':
      box(13, 5, 8, 4, STEEL);
      for (const x of [-4, 0, 4]) {
        tank(.65, .9, 5, 8.5, LIGHT, x);
        for (const y of [7.6, 8.8, 10]) tank(1.3, 1.3, .45, y, '#a8734c', x);
      }
      box(21, .5, 1, 9, GOLD, 0, -6);
      break;
    case 'lab':
      shed(20, 13, 7, '#c6e0df');
      for (const x of [-6, 0, 6]) box(3.5, 2.1, .7, 5.4, WATER, x, 6.6);
      box(3, 3, 3, 10, STEEL, 5);
      break;
    case 'coreShed':
      posts(13, 7, 8);
      box(28, 1.8, 17, 10, '#a55e45');
      box(24, 7, 1, 5, LIGHT, 0, -7);
      for (const x of [-8, 0, 8]) {
        for (const y of [3, 5, 7]) box(6, .9, 5, y, '#a48559', x, 1);
      }
      break;
    case 'scale':
      box(7, .7, 17, 2, STEEL);
      for (const x of [-3.6, 3.6]) box(.5, .5, 17, 2.5, GOLD, x);
      shed(5, 6, 4, STEEL, 6, -3);
      box(3.2, 1.4, .4, 3.9, '#76a6aa', 6, .2);
      break;
    case 'gate':
      shed(7, 7, 5, GOLD, -3);
      box(3.5, 1.6, .6, 4.7, WATER, -3, 3.6);
      box(11, .65, .85, 3.5, GOLD, 3, 5);
      break;
    case 'workshop':
      shed(22, 16, 10, STEEL);
      for (const x of [-6, 6]) box(7, 7, .7, 5, STEEL, x, 8.1);
      break;
  }
  return group;
}
