import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MoldeSchema } from '../../src/model/molde';
import { RAIZ } from '../helpers/plataformaNode';

const carpeta = join(RAIZ, 'public/moldes/agujeta');
const crudo = JSON.parse(readFileSync(join(carpeta, 'molde.json'), 'utf8'));
const modelo = MoldeSchema.parse(crudo).modelo3d!;

/** Cabecera JSON de un GLB. */
function leerGlb(ruta: string) {
  const b = readFileSync(ruta);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as {
    meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
    nodes: { name: string; mesh?: number }[];
    accessors: { count: number }[];
  };
}

describe('modelo 3D del guante', () => {
  const glb = leerGlb(join(carpeta, modelo.glb));
  const mallas = new Map(glb.meshes.map((m) => [m.name, m.primitives[0]!]));

  it('el GLB trae exactamente las piezas declaradas en molde.json', () => {
    expect([...mallas.keys()].sort()).toEqual(Object.keys(modelo.piezas).sort());
  });
  it('las 13 zonas tienen su propia pieza', () => {
    expect(new Set(Object.values(modelo.piezas).flatMap((p) => (p.zona ? [p.zona] : []))).size).toBe(13);
  });
  it('las piezas con volumen traen sombra horneada y las calcomanías traen mapeo', () => {
    for (const [nombre, p] of Object.entries(modelo.piezas)) {
      const a = mallas.get(nombre)!.attributes;
      if (p.tipo === 'calcomania') expect(a, nombre).toHaveProperty('TEXCOORD_0');
      else expect(a, nombre).toHaveProperty('COLOR_0');
      expect(a, nombre).toHaveProperty('NORMAL');
    }
  });
  it('cabe en un teléfono: menos de 230 mil triángulos por guante y menos de 3 MB en total', () => {
    const tri = glb.meshes.reduce((s, m) => s + glb.accessors[m.primitives[0]!.indices]!.count / 3, 0);
    expect(tri).toBeLessThan(230_000);
    const archivos = new Set([modelo.glb, modelo.pielFrente, modelo.pielAtras, modelo.grano, modelo.trenza, ...Object.values(modelo.piezas).flatMap((p) => (p.textura ? [p.textura] : []))]);
    let bytes = 0;
    for (const f of archivos) {
      expect(existsSync(join(carpeta, f)), f).toBe(true);
      bytes += statSync(join(carpeta, f)).size;
    }
    expect(bytes).toBeLessThan(3 * 1024 * 1024);
  });
  it('la silueta calca la referencia (medición de modelado/verificar.py)', () => {
    const f = JSON.parse(readFileSync(join(RAIZ, 'modelado/fidelidad.json'), 'utf8'));
    expect(f.dorso.silueta_iou).toBeGreaterThan(0.965);
    expect(f.palma.silueta_iou).toBeGreaterThan(0.96);
  });
  it('rechaza una pieza que apunte a una zona inexistente o una zona sin pieza', () => {
    const malo = structuredClone(crudo);
    malo.modelo3d.piezas.z01.zona = 'nariz';
    const r = MoldeSchema.safeParse(malo);
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message).join(' ')).toMatch(/nariz/);
  });
});
