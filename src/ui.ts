import { UPGRADES, meta } from './meta';

// Full-screen menus (title, results, upgrades). Plain DOM, no framework.
const root = document.createElement('div');
root.style.cssText =
  'position:fixed;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px;box-sizing:border-box;background:rgba(8,12,18,0.82);color:#fff;font:18px system-ui,sans-serif;text-align:center;overflow-y:auto';
document.body.appendChild(root);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, css = '', text = '') {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
}

function button(label: string, onClick: () => void, primary = true) {
  const b = el(
    'button',
    `font-size:19px;padding:12px 26px;border:0;border-radius:10px;font-weight:700;min-width:170px;cursor:pointer;` +
      (primary ? 'background:#4fc3f7;color:#012' : 'background:#33414f;color:#fff'),
    label,
  );
  b.addEventListener('click', onClick);
  return b;
}

function show(...children: HTMLElement[]) {
  root.replaceChildren(...children);
  root.style.display = 'flex';
}

export const ui = {
  hide() { root.style.display = 'none'; },

  menu(onPlay: () => void) {
    const upgrades = () => ui.upgrades(() => ui.menu(onPlay));
    show(
      el('div', 'font-size:38px;font-weight:800;letter-spacing:1px', 'Overworld Conquest'),
      el('div', 'opacity:0.8', `XP bank: ${meta.bank}`),
      button('Play', onPlay),
      button('Upgrades', upgrades, false),
    );
  },

  results(title: string, earned: number, onPlay: () => void) {
    const upgrades = () => ui.upgrades(() => ui.results(title, earned, onPlay));
    show(
      el('div', 'font-size:38px;font-weight:800', title),
      el('div', '', `XP earned: ${earned}`),
      el('div', 'opacity:0.8', `XP bank: ${meta.bank}`),
      button('Upgrades', upgrades),
      button('Play again', onPlay, false),
    );
  },

  upgrades(onBack: () => void) {
    const render = () => {
      const rows = UPGRADES.map((u) => {
        const lvl = meta.level(u.id);
        const cost = meta.cost(u.id);
        const row = el(
          'div',
          'display:flex;align-items:center;justify-content:space-between;gap:12px;width:min(92vw,440px);padding:10px 12px;border-radius:10px;background:#1f2a36;text-align:left',
        );
        const info = el('div', 'flex:1');
        info.append(
          el('div', 'font-weight:700', `${u.name}  ${lvl}/${u.maxLevel}`),
          el('div', 'font-size:14px;opacity:0.8', lvl === 0 ? 'No bonus yet' : u.describe(lvl)),
        );
        const buy = el(
          'button',
          'font-size:16px;padding:8px 14px;border:0;border-radius:8px;font-weight:700;min-width:84px;' +
            (cost !== null && meta.canBuy(u.id) ? 'background:#7bd88f;color:#012;cursor:pointer' : 'background:#33414f;color:#8a97a5'),
          cost === null ? 'MAX' : `Buy ${cost}`,
        );
        buy.disabled = cost === null || !meta.canBuy(u.id);
        buy.addEventListener('click', () => { if (meta.buy(u.id)) render(); });
        row.append(info, buy);
        return row;
      });
      show(
        el('div', 'font-size:32px;font-weight:800', 'Upgrades'),
        el('div', 'opacity:0.85', `XP bank: ${meta.bank}`),
        ...rows,
        button('Back', onBack, false),
      );
    };
    render();
  },
};
