type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** Skapar element. `on*` blir lyssnare, `text`/`class`/`style` hanteras, övrigt blir attribut. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('aria-') && typeof v === 'boolean') { el.setAttribute(k, String(v)); continue; }
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = v as string;
    else if (k === 'style') el.style.cssText = v as string;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => c !== false && c !== null && c !== undefined));
  return el;
}

export function btn(label: string, onclick: () => void, cls = 'btn', props: Props = {}) {
  return h('button', { type: 'button', class: cls, onclick, ...props }, label);
}

/** Knapp för det som inte går att ångra: kräver ett andra tryck. */
export function confirmBtn(label: string, sure: string, action: () => void, cls = 'btn quiet') {
  let armed = 0;
  const b = btn(label, () => {
    if (armed) { clearTimeout(armed); armed = 0; reset(); action(); return; }
    b.textContent = sure;
    b.classList.add('armed');
    armed = window.setTimeout(() => { armed = 0; reset(); }, 3000);
  }, cls);
  const reset = () => { b.textContent = label; b.classList.remove('armed'); };
  return b;
}
