import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearDiseno, type Diseno } from '../../src/model/diseno';
import { Autoguardado, type EstadoGuardado } from '../../src/storage/autoguardado';
import { catalogo, molde } from '../helpers/datos';

const base = crearDiseno(molde, catalogo), con = (nombre: string, id = 'd1'): Diseno => ({ ...base, id, nombre });
let guardados: string[], estados: EstadoGuardado[], falla: boolean, auto: Autoguardado;

beforeEach(() => {
  vi.useFakeTimers();
  [guardados, estados, falla] = [[], [], false];
  auto = new Autoguardado(async (d) => {
    await new Promise((r) => setTimeout(r, 50)); // el disco tarda
    if (falla) throw new DOMException('lleno', 'QuotaExceededError');
    guardados.push(d.nombre);
  }, (e) => estados.push(e));
});
afterEach(() => { vi.useRealTimers(); });

describe('guardado automático', () => {
  it('espera un segundo desde el último cambio y guarda sólo ése', async () => {
    auto.cambio(con('a'));
    await vi.advanceTimersByTimeAsync(900);
    auto.cambio(con('b'));
    await vi.advanceTimersByTimeAsync(990);
    expect(guardados).toEqual([]);
    await vi.advanceTimersByTimeAsync(20);
    expect([guardados, auto.hayPendiente]).toEqual([[], true]); // se está escribiendo: todavía no queda
    await vi.advanceTimersByTimeAsync(80);
    expect(guardados).toEqual(['b']);
    expect(estados.at(-1)).toBe('guardado');
    expect(auto.hayPendiente).toBe(false);
  });

  it('al salir guarda de inmediato y avisa cuando terminó', async () => {
    auto.cambio(con('a'));
    const listo = auto.vaciar();
    await vi.advanceTimersByTimeAsync(60);
    await listo;
    expect(guardados).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(5000);
    expect(guardados).toEqual(['a']);
  });

  it('un cambio mientras se escribe el anterior también se guarda, y al final', async () => {
    auto.cambio(con('a'));
    void auto.vaciar();
    await vi.advanceTimersByTimeAsync(10);
    auto.cambio(con('b'));
    await vi.advanceTimersByTimeAsync(60);
    expect(estados.at(-1)).toBe('pendiente');
    await vi.advanceTimersByTimeAsync(1100);
    expect(guardados).toEqual(['a', 'b']);
  });

  it('abrir otro diseño no pierde lo del anterior', async () => {
    auto.cambio(con('a', 'd1'));
    auto.cambio(con('b', 'd2'));
    await vi.advanceTimersByTimeAsync(1200);
    expect(guardados).toEqual(['a', 'b']);
  });

  it('si no se puede guardar lo dice y vuelve a intentar', async () => {
    falla = true;
    auto.cambio(con('a'));
    await vi.advanceTimersByTimeAsync(1100);
    expect(estados.at(-1)).toBe('error');
    expect(auto.hayPendiente).toBe(true);
    falla = false;
    await vi.advanceTimersByTimeAsync(5100);
    expect(guardados).toEqual(['a']);
    expect(estados.at(-1)).toBe('guardado');
  });

  it('si falla uno, al reintentar no encima lo viejo sobre lo nuevo', async () => {
    falla = true;
    auto.cambio(con('a'));
    void auto.vaciar();
    await vi.advanceTimersByTimeAsync(10);
    auto.cambio(con('b'));
    await vi.advanceTimersByTimeAsync(100);
    falla = false;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(guardados).toEqual(['b']);
  });

  it('lo que no se pudo guardar de un diseño no se pierde por seguir con otro', async () => {
    falla = true;
    auto.cambio(con('a', 'd1'));
    await vi.advanceTimersByTimeAsync(1100);
    auto.cambio(con('b', 'd2'));
    await vi.advanceTimersByTimeAsync(3000);
    auto.cambio(con('c', 'd2'));
    falla = false;
    await vi.advanceTimersByTimeAsync(1200);
    expect(guardados).toEqual(['a', 'c']);
    expect(estados.at(-1)).toBe('guardado');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(guardados).toEqual(['a', 'c']);
  });

  it('un diseño eliminado no revive, ni con lo que estaba pendiente ni con lo que falló', async () => {
    auto.cambio(con('a'));
    await auto.olvidar('d1');
    falla = true;
    auto.cambio(con('b'));
    void auto.vaciar();
    const olvidado = auto.olvidar('d1');
    await vi.advanceTimersByTimeAsync(60);
    await olvidado;
    falla = false;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(guardados).toEqual([]);
    expect(auto.hayPendiente).toBe(false);
  });
});
