import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Mesh, Matrix3, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { DatosPiel } from '../../src/engine3d/superficie';
import type { Modelo3D } from '../../src/engine3d/tipos';
import { RAIZ } from './plataformaNode';

const CARPETA = join(RAIZ, 'public/moldes/agujeta');

/** Bloque modelo3d de molde.json, tal cual está en el archivo. */
export function modeloDelGuante(): Modelo3D {
  return (JSON.parse(readFileSync(join(CARPETA, 'molde.json'), 'utf8')) as { modelo3d: Modelo3D }).modelo3d;
}

/** Toda la piel del guante real en una sola malla, con las transformaciones de sus nodos ya aplicadas. */
export async function pielDelGuante(modelo = modeloDelGuante()): Promise<DatosPiel> {
  const b = readFileSync(join(CARPETA, modelo.glb));
  const glb = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
  glb.scene.updateMatrixWorld(true);
  const mallas: Mesh[] = [];
  glb.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    // GLTFLoader puede poner el nombre en la malla o en su nodo padre.
    const nombre = [o.name, o.parent?.name ?? ''].find((n) => n in modelo.piezas);
    if (nombre && modelo.piezas[nombre]!.tipo === 'piel') mallas.push(o);
  });
  if (!mallas.length) throw new Error('El GLB no trae piezas de piel');
  const vertices = mallas.reduce((s, m) => s + m.geometry.getAttribute('position').count, 0);
  const indices = mallas.reduce((s, m) => s + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count), 0);
  const pos = new Float32Array(vertices * 3), nor = new Float32Array(vertices * 3), idx = new Uint32Array(indices);
  const v = new Vector3(), m3 = new Matrix3();
  let v0 = 0, i0 = 0;
  for (const m of mallas) {
    const p = m.geometry.getAttribute('position'), n = m.geometry.getAttribute('normal'), ix = m.geometry.index;
    m3.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(pos, (v0 + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(m3).normalize().toArray(nor, (v0 + i) * 3);
    }
    const cuantos = ix?.count ?? p.count;
    // Un nodo reflejado invierte el sentido de sus triángulos.
    const volteado = m.matrixWorld.determinant() < 0;
    for (let i = 0; i < cuantos; i++) {
      const j = volteado ? i - (i % 3) + (2 - (i % 3)) : i;
      idx[i0 + i] = v0 + (ix ? ix.getX(j) : j);
    }
    v0 += p.count;
    i0 += cuantos;
  }
  return { pos, nor, idx };
}
