/** The page at the end of a dig: how deep against the best, the haul counting up, badges, what comes next. */
import { formatNum } from '../shared/theme';
import { spriteUrl } from '../render/sprites';
import { button, el, pop, reducedMotion, type UiContext } from '../ui/dom';
import { gemIcon } from '../ui/icons';
import { digImg, gearArt, haulHtml, hammerUrl, oreIcon } from './uiArt';
import type { DigHaul, DigView } from './types';

export interface DigTally {
  best: number; // the deepest floor before this run; -1 when the run was picked up after a reload
  bosses: number;
  veins: number;
  relics: number; // found for the first time
  stops: number; // boss blows stopped
  hammer: string; // a hammer won on the way
}

export interface RecapHooks {
  camp(): void;
  again(): void;
  upgraded(node: Element): void;
  later(ms: number, run: () => void): void;
}

const PRIZE_ART: Record<number, string> = { 5: 'drill', 10: 'ember', 15: 'starfall' };
const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;

export function renderRecap(
  box: HTMLElement, ui: UiContext, v: DigView, tally: Readonly<DigTally>, milestone: string, on: RecapHooks,
): void {
  const { engine, sound } = ui;
  const run = v.save.run!;
  const fell = run.outcome === 'collapsed';
  // a floor counts as reached once its stairs were found
  const deepest = v.save.bestFloor;
  const record = tally.best >= 0 && deepest > tally.best;
  const next = v.milestones.find((m) => !m.paid && m.floor > deepest) ?? v.milestones.find((m) => !m.paid);
  const goal = Math.max(next?.floor ?? deepest, run.floor, 1);
  const lost: DigHaul = run.lost ?? { coins: 0, gems: 0, ore: 0 };

  const badges: [string, string][] = [];
  if (tally.hammer) badges.push([`<img class="ico" alt="" src="${hammerUrl(engine.state(), tally.hammer)}">`, 'Hammer won!']);
  if (tally.bosses) badges.push([digImg('relic-skull'), many(tally.bosses, 'boss beaten', 'bosses beaten')]);
  if (tally.stops) badges.push([digImg('relic-shield'), many(tally.stops, 'blow stopped', 'blows stopped')]);
  if (tally.veins) badges.push([`<img class="ico" alt="" src="${spriteUrl('crystal/boreal-opal') ?? ''}">`, many(tally.veins, 'vein cleared', 'veins cleared')]);
  if (tally.relics) badges.push([digImg('relic-star'), many(tally.relics, 'new relic', 'new relics')]);

  const at = (floor: number): string => `${Math.max(0, Math.min(100, (floor / goal) * 100)).toFixed(1)}%`;
  const first = el('div', 'dg-rc');
  first.innerHTML = `${fell ? '' : '<i class="dg-rays"></i>'}
    <h3 class="dg-end">${fell ? 'Cave-in!' : 'Banked!'}</h3>
    <div class="dg-depth${record ? ' is-record' : ''}">
      <p class="dg-reached"><span>Floor <b>${run.floor}</b></span><em>${record ? 'New record!' : `Best: floor ${Math.max(deepest, 1)}`}</em></p>
      <div class="dg-track"><i style="--to:${(Math.min(1, run.floor / goal)).toFixed(3)}"></i>${
        tally.best > 0 ? `<u style="left:${at(tally.best)}" title="Old best"></u>` : ''}</div>
      <p class="dg-tracknote"><span>${tally.best > 0 ? `Old best: floor ${tally.best}` : 'Your first mark'}</span><span>${next ? `Floor ${next.floor}` : ''}</span></p>
    </div>
    <div class="dg-stake"><small>${fell ? 'Saved from the rubble' : 'Yours to keep'}</small><div class="dg-sum">${
      haulHtml(run.haul) || '<span class="dg-empty">Nothing</span>'}</div>${
      fell && haulHtml(lost) ? `<p class="dg-lostline">Lost below: ${haulHtml(lost)}</p>` : ''}</div>`;

  const second = el('div', 'dg-rc');
  if (badges.length) {
    second.appendChild(el('div', 'dg-badges', badges.slice(0, 4).map(([art, text], i) =>
      `<span style="animation-delay:${520 + i * 130}ms">${art}<b>${text}</b></span>`).join(''), 'dig-badges'));
  }

  // the cheapest gear still to be had: the thing the ore is for
  const ore = el('div', 'dg-orebar', '', 'dig-orebar');
  const drawOre = (): void => {
    const now = engine.dig.view();
    const g = now.gear.filter((x) => x.cost !== null).sort((a, b) => a.cost! - b.cost!)[0];
    ore.hidden = !g;
    if (!g) return;
    const have = now.save.ore;
    const ready = have >= g.cost!;
    ore.innerHTML = `<span class="dg-gearico">${gearArt(g.id)}</span>
      <span class="dg-oretext"><b>${g.name}, level ${g.level + 1}</b>
      <span class="dg-orefill"><i style="transform:scaleX(${Math.min(1, have / g.cost!).toFixed(3)})"></i><small>${oreIcon()}${formatNum(have)} / ${formatNum(g.cost!)}</small></span></span>`;
    if (!ready) return;
    ore.appendChild(button('btn btn-green btn-sm can-buy', '<b>Upgrade</b>', 'dig-upgrade', () => {
      if (!engine.dig.buyGear(g.id)) return sound.ui('denied');
      sound.ui('buy');
      drawOre();
      pop(ore, 1.04, 320);
      on.upgraded(ore);
    }));
  };
  drawOre();
  second.appendChild(ore);

  if (milestone) second.appendChild(el('p', 'dg-warn is-prize', `${digImg('relic-hammer')}<span>Won: ${milestone}</span>`));
  if (next) {
    const art = PRIZE_ART[next.floor];
    const url = art ? spriteUrl(`hammer/${art}`) : undefined;
    const togo = next.floor - deepest;
    second.appendChild(el('div', 'dg-nextprize', `${url ? `<img class="ico" alt="" src="${url}">` : gemIcon()}
      <span><b>Floor ${next.floor}: ${art ? `${art[0]!.toUpperCase()}${art.slice(1)} hammer` : next.label}</b><small>${
        togo > 0 ? `${many(togo, 'floor', 'floors')} to go` : 'Right below'}</small></span>`, 'dig-next-prize'));
  }

  const row = el('div', 'dg-choices');
  row.appendChild(button('btn btn-blue btn-big', '<b>To camp</b>', 'dig-camp', on.camp));
  if (v.save.lanterns > 0) {
    row.appendChild(button('btn btn-gold btn-big', `<b>Dig again</b><small>${many(v.save.lanterns, 'lantern', 'lanterns')}</small>`, 'dig-again', on.again));
  }
  second.appendChild(row);
  box.append(first, second);

  // the haul counts up, one pile after another
  const piles: [string, number][] = [['coins', run.haul.coins], ['gems', run.haul.gems], ['ore', run.haul.ore]];
  let wait = 260;
  for (const [cls, n] of piles) {
    const label = first.querySelector<HTMLElement>(`.dg-sum .is-${cls} b`);
    if (!label || !n || reducedMotion()) continue;
    const pill = label.parentElement!;
    label.textContent = '0';
    const steps = Math.min(16, n);
    for (let k = 1; k <= steps; k++) {
      on.later(wait + (k / steps) ** 0.8 * 520, () => {
        label.textContent = formatNum(Math.round((n * k) / steps));
        if (k === steps) {
          pop(pill, 1.22, 300);
          sound.ui(cls === 'coins' ? 'reward' : 'claim');
        }
      });
    }
    wait += 420;
  }
}
