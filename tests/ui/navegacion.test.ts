import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUI, type Pantalla } from '../../src/store/ui';
import { iniciarNavegacion, irA, irACorregir } from '../../src/ui/navegacion';

/** El historial de un navegador: `go` avisa después, como el de verdad. */
let pila: unknown[], en: number, oyentes: ((e: { state: unknown }) => void)[], hojas: { close(): void }[], dejar: () => void;
const espera = () => new Promise((r) => setTimeout(r, 5));
const ir = (n: number) => { setTimeout(() => { if (!pila[en + n]) return; en += n; for (const f of [...oyentes]) f({ state: pila[en] }); }, 0); };
const atras = async () => { ir(-1); await espera(); };
const estado = () => [useUI.getState().pantalla, en];

beforeEach(() => {
  pila = [null]; en = 0; oyentes = []; hojas = [];
  vi.stubGlobal('history', {
    get state() { return pila[en]; },
    pushState: (s: unknown) => { pila = [...pila.slice(0, en + 1), s]; en++; },
    replaceState: (s: unknown) => { pila[en] = s; },
    go: ir,
  });
  vi.stubGlobal('document', { querySelectorAll: () => ({ length: hojas.length, forEach: (f: (h: { close(): void }) => void) => [...hojas].forEach(f) }) });
  vi.stubGlobal('addEventListener', (t: string, f: never) => { if (t === 'popstate') oyentes.push(f); });
  vi.stubGlobal('removeEventListener', (t: string, f: never) => { if (t === 'popstate') oyentes = oyentes.filter((x) => x !== f); });
});
afterEach(() => { dejar(); vi.unstubAllGlobals(); });
const abrir = (p: Pantalla) => { dejar = iniciarNavegacion(p); };

describe('atrás', () => {
  it('de revisar regresa al editor y de ahí a la lista', async () => {
    abrir('bienvenida');
    irA('editor');
    irA('revisar');
    expect(estado()).toEqual(['revisar', 2]);
    await atras();
    expect(estado()).toEqual(['editor', 1]);
    await atras();
    expect(estado()).toEqual(['disenos', 0]);
  });

  it('con una hoja abierta sólo la cierra', async () => {
    abrir('editor');
    irA('revisar');
    hojas = [{ close() { hojas = []; } }];
    await atras();
    await espera();
    expect([...estado(), hojas.length]).toEqual(['revisar', 2, 0]);
    await atras();
    expect(estado()).toEqual(['editor', 1]);
  });

  it('lo que se abre desde la revisión regresa a la revisión', async () => {
    abrir('editor');
    irA('revisar');
    irACorregir();
    expect([...estado(), useUI.getState().corrige]).toEqual(['editor', 3, true]);
    irA('revisar'); // la flecha de arriba, o «Sigue: Revisar»
    await espera();
    expect([...estado(), useUI.getState().corrige]).toEqual(['revisar', 2, false]);
    irACorregir();
    await atras();
    expect(estado()).toEqual(['revisar', 2]);
    irA('editor');
    await espera();
    expect([...estado(), useUI.getState().corrige]).toEqual(['editor', 1, false]);
  });

  it('al recargar se queda donde estaba', () => {
    pila = [{ pantalla: 'disenos' }, { pantalla: 'editor' }, { pantalla: 'revisar' }, { pantalla: 'editor', corrige: true }]; en = 3;
    abrir('editor');
    expect([...estado(), useUI.getState().corrige]).toEqual(['editor', 3, true]);
  });

  it('si al recargar ya no hay diseño abierto, empieza desde el principio', async () => {
    pila = [{ pantalla: 'disenos' }, { pantalla: 'editor' }, { pantalla: 'revisar' }]; en = 2;
    abrir('disenos');
    await espera();
    expect([...estado(), (pila[0] as { pantalla: string }).pantalla]).toEqual(['disenos', 0, 'disenos']);
  });
});
