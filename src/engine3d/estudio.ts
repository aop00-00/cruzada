import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PMREMGenerator, PlaneGeometry, Scene, SphereGeometry, type Texture, type WebGLRenderer } from 'three';

/**
 * Estudio fotográfico virtual: cajas de luz sobre un fondo oscuro, horneadas a un
 * mapa de entorno. No descarga ningún HDR.
 */
export function crearEstudio(renderer: WebGLRenderer): Texture {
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
