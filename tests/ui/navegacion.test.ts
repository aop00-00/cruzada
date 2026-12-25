import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUI, type Pantalla } from '../../src/store/ui';
import { ampliar, iniciarNavegacion, irA, irACorregir, reducir } from '../../src/ui/navegacion';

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
    back: () => ir(-1),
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

describe('pantalla completa', () => {
  const completa = () => useUI.getState().completa;

  it('«atrás» y «Reducir» regresan a donde se estaba, y nada más', async () => {
    abrir('editor');
    irA('revisar');
    for (const salir of [() => ir(-1), reducir]) {
      ampliar();
      expect([...estado(), completa()]).toEqual(['revisar', 3, true]);
      salir();
      await espera();
      expect([...estado(), completa()]).toEqual(['revisar', 2, false]);
    }
  });

  it('dos toques seguidos no abren dos veces ni se van de más', async () => {
    abrir('editor');
    ampliar();
    ampliar();
    expect(en).toBe(2);
    reducir();
    reducir();
    await espera();
    expect([...estado(), completa()]).toEqual(['editor', 1, false]);
  });

  it('desde lo que se corrige regresa a corregir', async () => {
    abrir('editor');
    irA('revisar');
    irACorregir();
    ampliar();
    expect(en).toBe(4);
    await atras();
    expect([...estado(), useUI.getState().corrige, completa()]).toEqual(['editor', 3, true, false]);
  });

  it('al recargar sigue completa, y no se puede en la lista', async () => {
    pila = [{ pantalla: 'disenos' }, { pantalla: 'editor' }, { pantalla: 'editor', completa: true }]; en = 2;
    abrir('editor');
    expect(completa()).toBe(true);
    reducir();
    await espera();
    expect([...estado(), completa()]).toEqual(['editor', 1, false]);
    await atras();
    ampliar();
    expect([...estado(), completa()]).toEqual(['disenos', 0, false]);
  });
});
