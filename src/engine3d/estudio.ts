import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, Color, Mesh, MeshBasicMaterial, PMREMGenerator, PlaneGeometry, Scene, SphereGeometry, type Texture, type WebGLRenderer } from 'three';
import type { Estudio3D } from './tipos';

/**
 * Estudio fotográfico virtual: cajas de luz sobre un fondo oscuro, horneadas a un
 * mapa de entorno. No descarga ningún HDR. Con `propio`, el que declara el producto; sin él, el del guante.
 */
export function crearEstudio(renderer: WebGLRenderer, propio?: Estudio3D): Texture {
  return hornear(renderer, propio ? escenaPropia(propio) : escenaDelGuante());
}

function escenaDelGuante(): Scene {
  const escena = new Scene();
  const cuarto = new Mesh(new SphereGeometry(50, 32, 16), new MeshBasicMaterial({ color: new Color(0.03, 0.031, 0.035), side: BackSide }));
  escena.add(cuarto);
  const luz = (x: number, y: number, z: number, ancho: number, alto: number, intensidad: number, tono: [number, number, number] = [1, 1, 1]) => {
    const m = new Mesh(new PlaneGeometry(ancho, alto), new MeshBasicMaterial({ color: new Color(...tono).multiplyScalar(intensidad), side: 2 }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    escena.add(m);
  };
  luz(-15, 19, 19, 12, 8, 34, [1, 0.985, 0.96]); // principal, arriba a la izquierda
  luz(15, 21, 15, 7, 6, 17, [1, 0.99, 0.97]); // hombro derecho
  luz(24, 5, 12, 4, 24, 4.2, [0.95, 0.98, 1]); // relleno lateral alto y angosto
  luz(0, 28, 8, 24, 9, 3.4); // cenital
  luz(-26, 6, -14, 5, 26, 2.8, [0.92, 0.96, 1]); // contraluz izquierdo
  luz(26, 10, -16, 5, 26, 2.8, [0.92, 0.96, 1]); // contraluz derecho
  // Sin luz frontal: su reflejo cae parejo sobre toda la cara y lava los colores oscuros.
  const piso = new Mesh(new BoxGeometry(80, 0.1, 80), new MeshBasicMaterial({ color: new Color(0.05, 0.05, 0.055) }));
  piso.position.y = -18;
  escena.add(piso);
  return escena;
}

/** Cajas grandes de orilla suave que se suman a un fondo que va del piso al techo. */
function escenaPropia({ fondo: [piso, horizonte, techo], cajas, orilla }: Estudio3D): Scene {
  const escena = new Scene();
  const cuarto = new SphereGeometry(50, 32, 32), alto = cuarto.getAttribute('position');
  pintar(cuarto, (i) => {
    const s = alto.getY(i) / 50; // seno de la altura: -1 piso, 1 techo
    return horizonte + ((s < 0 ? piso : techo) - horizonte) * Math.abs(s);
  });
  escena.add(new Mesh(cuarto, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
  for (const { lugar, medida, intensidad } of cajas) {
    const plano = new PlaneGeometry(...medida, 24, 24), uv = plano.getAttribute('uv');
    const cae = (u: number) => { const t = Math.min(1, (1 - Math.abs(2 * u - 1)) / Math.max(1e-3, orilla)); return t * t * (3 - 2 * t); };
    pintar(plano, (i) => intensidad * cae(uv.getX(i)) * cae(uv.getY(i)));
    const caja = new Mesh(plano, new MeshBasicMaterial({ vertexColors: true, side: 2, blending: AdditiveBlending, depthWrite: false, transparent: true }));
    caja.position.set(...lugar);
    caja.lookAt(0, 0, 0);
    escena.add(caja);
  }
  return escena;
}

/** Luz de cada vértice. */
function pintar(g: PlaneGeometry | SphereGeometry, luz: (i: number) => number) {
  const n = g.getAttribute('position').count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.fill(luz(i), i * 3, i * 3 + 3);
  g.setAttribute('color', new BufferAttribute(c, 3));
}

function hornear(renderer: WebGLRenderer, escena: Scene): Texture {
  const pmrem = new PMREMGenerator(renderer);
  const mapa = pmrem.fromScene(escena, 0.012).texture;
  pmrem.dispose();
  escena.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  return mapa;
}
