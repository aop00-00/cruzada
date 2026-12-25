/**
 * ¿Se ve este elemento? Es lo que hace `checkVisibility`, que los iPhone anteriores a iOS 17.4 no tienen. `yOpaco`: además, que ni él ni
 * lo que lo contiene esté transparente.
 */
export function seVe(e: Element, yOpaco = false): boolean {
  if (!e.getClientRects().length || getComputedStyle(e).visibility !== 'visible') return false;
  if (yOpaco) for (let p: Element | null = e; p; p = p.parentElement) if (getComputedStyle(p).opacity === '0') return false;
  return true;
}
