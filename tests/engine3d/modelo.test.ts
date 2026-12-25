import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { conRutas, IndiceSchema, MoldeSchema } from '../../src/model/molde';
import { RAIZ } from '../helpers/plataformaNode';

const carpeta = join(RAIZ, 'public/moldes/agujeta');
const crudo = JSON.parse(readFileSync(join(carpeta, 'molde.json'), 'utf8'));
const molde = MoldeSchema.parse(crudo);
const modelo = molde.modelo3d!;
const logos = Object.values(modelo.logos);
const MB = 1024 * 1024;

/** Cabecera JSON de un GLB. */
function leerGlb(ruta: string) {
  const b = readFileSync(ruta);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as {
    meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
    nodes: { name: string; mesh?: number; scale?: number[]; translation?: number[] }[];
    accessors: { count: number }[];
  };
}

/** Peso de una lista de archivos del molde, sin repetir. Falla si falta alguno. */
function peso(archivos: string[]) {
  let bytes = 0;
  for (const f of new Set(archivos)) {
    expect(existsSync(join(carpeta, f)), f).toBe(true);
    bytes += statSync(join(carpeta, f)).size;
  }
  return bytes;
}

describe('modelo 3D del guante', () => {
  const glb = leerGlb(join(carpeta, modelo.glb));
  const mallas = new Map(glb.meshes.map((m) => [m.name, m.primitives[0]!]));

  it('el GLB trae exactamente las piezas declaradas en molde.json', () => {
    expect([...mallas.keys()].sort()).toEqual(Object.keys(modelo.piezas).sort());
  });
  it('las 13 zonas se cubren entre las piezas y las capas de los logos', () => {
    const dePiezas = Object.values(modelo.piezas).flatMap((p) => (p.zona ? [p.zona] : []));
    const deLogos = logos.flatMap((l) => l.capas.flatMap((c) => (c.zona ? [c.zona] : [])));
    expect([...new Set([...dePiezas, ...deLogos])].sort()).toEqual(molde.zonas.map((z) => z.id).sort());
    expect(molde.zonas).toHaveLength(13);
    // Un logo no puede ser también una malla fija: al moverlo se vería dos veces.
    expect(deLogos.filter((z) => dePiezas.includes(z))).toEqual([]);
  });
  it('todas las piezas traen sombra horneada, y las que llevan dibujo o trenza traen mapeo', () => {
    for (const [nombre, p] of Object.entries(modelo.piezas)) {
      const a = mallas.get(nombre)!.attributes;
      expect(a, nombre).toHaveProperty('COLOR_0');
      expect(a, nombre).toHaveProperty('NORMAL');
      if (p.textura || p.tipo === 'agujeta') expect(a, nombre).toHaveProperty('TEXCOORD_0');
    }
  });
  it('todas las piezas se comprimen con la misma rejilla (si no, se abren rendijas entre ellas)', () => {
    const rejillas = new Set(glb.nodes.filter((n) => n.mesh !== undefined).map((n) => JSON.stringify([n.scale, n.translation])));
    expect(rejillas.size).toBe(1);
  });
  it('cabe en un teléfono: menos de 230 mil triángulos por guante', () => {
    const tri = glb.meshes.reduce((s, m) => s + glb.accessors[m.primitives[0]!.indices]!.count / 3, 0);
    expect(tri).toBeLessThan(230_000);
  });
  it('la primera carga pesa menos de 3 MB, con los logos y su relieve', () => {
    const piezas = Object.values(modelo.piezas).flatMap((p) => (p.textura ? [p.textura] : []));
    const deLogos = logos.flatMap((l) => [...l.capas.map((c) => c.textura), l.relieve]);
    expect(peso([modelo.glb, modelo.pielFrente, modelo.pielAtras, modelo.grano, modelo.trenza, ...piezas, ...deLogos])).toBeLessThan(3 * MB);
  });
  it('las puntadas del bordado pesan menos de 900 KB entre todas', () => {
    expect(peso(logos.map((l) => l.puntadas))).toBeLessThan(900 * 1024);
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
  it('rechaza una zona que se quede sin pieza ni logo', () => {
    const malo = structuredClone(crudo);
    delete malo.modelo3d.logos.espada;
    const r = MoldeSchema.safeParse(malo);
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message).join(' ')).toMatch(/espada/);
  });
});

const { moldes } = IndiceSchema.parse(JSON.parse(readFileSync(join(RAIZ, 'public/moldes/index.json'), 'utf8')));
for (const { id, nombre, ruta, foto } of moldes) {
  const suya = join(RAIZ, 'public', ruta);
  // Uno que apenas se está haciendo todavía no trae su molde.
  describe.runIf(existsSync(join(suya, 'molde.json')))(`producto ${nombre}`, () => {
    it('cumple el contrato y trae todos sus archivos', () => {
      const m = MoldeSchema.parse(JSON.parse(readFileSync(join(suya, 'molde.json'), 'utf8'))), m3 = m.modelo3d!;
      expect(m.id).toBe(id);
      conRutas(m3, (r) => { expect(existsSync(join(suya, r)), r).toBe(true); return r; });
      if (foto) expect(existsSync(join(RAIZ, 'public', foto)), foto).toBe(true);
      const g = leerGlb(join(suya, m3.glb)), mallas = new Map(g.meshes.map((x) => [x.name, x.primitives[0]!]));
      expect([...mallas.keys()].sort()).toEqual(Object.keys(m3.piezas).sort());
      for (const [pieza, p] of Object.entries(m3.piezas)) {
        const a = mallas.get(pieza)!.attributes;
        expect(a, pieza).toHaveProperty('NORMAL');
        expect(a, pieza).toHaveProperty('COLOR_0');
        if (p.textura || p.tipo === 'agujeta' || p.tipo === 'tela') expect(a, pieza).toHaveProperty('TEXCOORD_0');
      }
      expect(new Set(g.nodes.filter((x) => x.mesh !== undefined).map((x) => JSON.stringify([x.scale, x.translation]))).size).toBe(1);
      const tri = g.meshes.reduce((s, x) => s + g.accessors[x.primitives[0]!.indices]!.count / 3, 0), unico = m3.vistas[0]!.guante === 'unico';
      expect(tri).toBeLessThan(unico ? 150_000 : 230_000);
      expect(m3.vistas.some((v) => v.id === m3.ficha!.vistas[0])).toBe(true);
    });
  });
}
