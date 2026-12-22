/**
 * The Deep Dig screen: the camp, the floor with its needle, the relic draft, the bank-or-descend
 * choice and the two endings. It reads engine.dig and only ever acts through it.
 */
import './dig.css';
import { preloadSprites } from '../render/sprites';
import { animate, burst, button, centreIn, el, flyIcons, pop, reducedMotion, setClass, setText, type UiContext } from '../ui/dom';
import { closeIcon, coinIcon, gemIcon } from '../ui/icons';
import { digImg, digSounds, hammerUrl, haulHtml, moodOf, oreIcon, relicImg } from './uiArt';
import { renderCamp, type CampState } from './uiCamp';
import { createScene } from './uiScene';
import type { DigEvent, DigHaul, DigView, RelicDef } from './types';

export interface DigScreen {
  readonly open: boolean;
  /** A floor or a draft is in play: other celebrations should wait. */
  readonly busy: boolean;
  show(): void;
  hide(): void;
  update(dt: number): void;
}

type Stop = 'camp' | 'floor' | 'relic' | 'choice' | 'over';

export function createDigScreen(layer: HTMLElement, ui: UiContext, blocked: () => boolean): DigScreen {
  const { engine, sound } = ui;
  const sfx = digSounds(sound);
  const scene = createScene();
  const camp: CampState = { tab: 'gear', relic: null };

  const screen = el('div', 'dg-screen', '', 'dig-screen');
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Deep Dig');
  screen.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  // ------------------------------------------------------------ the floor
  const play = el('div', 'dg-play');
  const top = el('div', 'dg-head');
  const leave = button('dg-x', closeIcon(), 'dig-leave', () => hide());
  leave.setAttribute('aria-label', 'Leave; the dig waits for you');
  const plate = el('div', 'dg-plate', '<b data-testid="dig-floor"></b><small></small>');
  const haulPill = el('div', 'dg-haul', '', 'dig-haul');
  top.append(leave, plate, haulPill);

  const info = el('div', 'dg-info');
  const hearts = el('div', 'dg-hearts', '', 'dig-stability');
  const relicRow = el('div', 'dg-relics');
  info.append(hearts, relicRow);
  const ladder = el('div', 'dg-ladder');
  const tip = el('div', 'dg-tip');
  tip.setAttribute('role', 'status');

  const hp = el('div', 'dg-hp', '<i class="dg-hplag"></i><i class="dg-hpfill"></i><span></span>');
  const hpFill = hp.querySelector<HTMLElement>('.dg-hpfill')!;
  const hpLag = hp.querySelector<HTMLElement>('.dg-hplag')!;
  const hpText = hp.querySelector('span')!;

  const foot = el('div', 'dg-foot');
  const meter = el('div', 'dg-meter', '<i class="dg-good"></i><i class="dg-perfect"></i><i class="dg-needle"><b></b></i>');
  const good = meter.querySelector<HTMLElement>('.dg-good')!;
  const perfect = meter.querySelector<HTMLElement>('.dg-perfect')!;
  const needle = meter.querySelector<HTMLElement>('.dg-needle')!;
  const strikeBtn = el('button', 'btn btn-red btn-big dg-strike', '<b>STRIKE!</b>', 'dig-strike');
  strikeBtn.type = 'button';
  foot.append(meter, strikeBtn);
  const ready = el('div', 'dg-ready', '<b>Get ready</b><i></i>', 'dig-countdown');
  const readyBar = ready.querySelector('i')!;
  scene.stage.appendChild(ready);
  /** The first-run lesson, over the floor; the needle holds still behind it. */
  const coach = el('div', 'dg-coach');
  play.append(top, info, ladder, scene.stage, hp, foot, tip);

  const campHost = el('div', 'dg-camphost');
  const card = el('div', 'dg-overlay');
  screen.append(scene.back, play, campHost, card, coach, scene.fx);

  let open = false;
  let stop: Stop = 'camp';
  /** An effect is playing; the next card waits until this moment. */
  let holdUntil = 0;
  let pending: Stop | null = null;
  let shownFloor = 0;
  let meterKey = '';
  let tipTimer = 0;
  let milestone = '';
  let coaching = '';
  let counting = false;
  let wasHalted = false;

  const taught = (id: string): boolean => engine.state().tips.includes(id);
  /** The lesson is for the very first dig only. */
  const firstDig = (v: DigView): boolean => v.save.runs <= 1 && v.save.run?.floor === 1;

  const LESSONS = [
    { id: 'dig-aim', title: 'Time your strike', text: 'Tap STRIKE while the needle is in the green. Gold is Perfect and bites far deeper.', at: 'aim' },
    { id: 'dig-hearts', title: 'Mind your hearts', text: 'A miss costs a heart. Lose them all and the shaft caves in on your haul.', at: 'hearts' },
  ] as const;

  function endCoach(): void {
    coaching = '';
    coach.className = 'dg-coach';
    coach.innerHTML = '';
    delete screen.dataset.coach;
  }

  function teach(): void {
    const lesson = LESSONS.find((l) => !taught(l.id));
    if (!lesson) {
      endCoach();
      engine.dig.resume();
      return;
    }
    coaching = lesson.id;
    screen.dataset.coach = lesson.at;
    coach.className = `dg-coach is-on at-${lesson.at}`;
    coach.innerHTML = '';
    const box = el('div', 'dg-coachbox', `<b>${lesson.title}</b><small>${lesson.text}</small>`, 'dig-coach');
    box.appendChild(button('btn btn-green dg-coachok', '<b>Got it</b>', 'dig-coach-ok', () => {
      sound.ui('tap');
      engine.markTip(lesson.id);
      teach();
    }));
    coach.appendChild(box);
  }

  const say = (title: string, text: string, ms = 2400, cls = ''): void => {
    // under the floor ladder; held sideways, the style sheet places it over the rock
    const wide = screen.clientHeight <= 540 && screen.clientWidth >= 500;
    // (measured a frame on, when the hearts and relics above the ladder are filled in)
    requestAnimationFrame(() => (tip.style.top = wide ? '' : `${ladder.offsetTop + ladder.offsetHeight + 8}px`));
    tip.className = `dg-tip is-on ${cls}`;
    tip.innerHTML = `<b></b><small></small>`;
    tip.querySelector('b')!.textContent = title;
    tip.querySelector('small')!.textContent = text;
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => tip.classList.remove('is-on'), ms);
  };

  const wait = (ms: number): void => {
    holdUntil = performance.now() + (reducedMotion() ? 0 : ms);
  };

  // ------------------------------------------------------------ syncing the floor
  function syncHud(v: DigView): void {
    const run = v.save.run;
    if (!run) return;
    const mood = moodOf(run.floor);
    setText(plate.querySelector('b')!, `Floor ${run.floor}`);
    setText(plate.querySelector('small')!, run.boss ? v.boss?.name ?? 'Boss rock' : mood.name);
    setClass(plate, 'is-boss', run.boss);
    const haul = haulHtml(run.haul) || '<span class="dg-empty">Haul empty</span>';
    if (haulPill.dataset.sig !== haul) {
      haulPill.dataset.sig = haul;
      haulPill.innerHTML = haul;
    }
    const beat = `${run.stability}/${run.maxStability}`;
    if (hearts.dataset.sig !== beat) {
      hearts.dataset.sig = beat;
      hearts.innerHTML = Array.from({ length: run.maxStability }, (_, i) =>
        `<span class="${i < run.stability ? 'on' : ''}">${digImg('heart')}</span>`).join('');
      hearts.setAttribute('aria-label', `Stability ${run.stability} of ${run.maxStability}`);
    }
    setClass(screen, 'is-danger', run.stability <= 1 && run.phase !== 'over');
    const url = hammerUrl(engine.state(), v.perk?.hammer);
    scene.setHammer(url);
    const relics = `${url.length}${v.perk?.hammer}|${run.relics.join()}`;
    if (relicRow.dataset.sig !== relics) {
      relicRow.dataset.sig = relics;
      relicRow.innerHTML = '';
      const perk = v.perk;
      if (perk && perk.hammer !== 'standard') {
        const b = button('dg-chiprelic is-hammer', `<img class="ico" src="${url}" alt="">`, 'dig-floor-perk', () => say(perk.name, perk.text));
        b.setAttribute('aria-label', `${perk.name}: ${perk.text}`);
        relicRow.appendChild(b);
      }
      for (const id of run.relics) {
        const r = v.relics.find((x) => x.id === id);
        if (!r) continue;
        const b = button(`dg-chiprelic is-${r.rarity.toLowerCase()}`, relicImg(id), undefined, () => say(r.name, r.text));
        b.setAttribute('aria-label', `${r.name}: ${r.text}`);
        relicRow.appendChild(b);
      }
    }
    const ratio = run.rockHp / Math.max(1, run.rockMaxHp);
    hpFill.style.transform = hpLag.style.transform = `scaleX(${ratio.toFixed(3)})`;
    setText(hpText, `${run.rockHp} / ${run.rockMaxHp}`);
    const seg = Math.floor((run.floor - 1) / 5) * 5;
    const key = `${run.floor}|${v.milestones.filter((m) => m.paid).length}`;
    if (ladder.dataset.sig !== key) {
      ladder.dataset.sig = key;
      ladder.innerHTML = Array.from({ length: 5 }, (_, i) => {
        const f = seg + i + 1;
        const boss = f % 5 === 0;
        const prize = v.milestones.some((m) => m.floor === f && !m.paid);
        return `<span class="${f < run.floor ? 'done' : f === run.floor ? 'now' : ''}${boss ? ' boss' : ''}">${boss ? digImg(prize ? 'relic-hammer' : 'relic-skull') : f}</span>`;
      }).join('');
    }
  }

  function syncMeter(v: DigView): void {
    const [g0, g1] = v.zones.good;
    const [p0, p1] = v.zones.perfect;
    const key = `${g0.toFixed(3)}|${g1.toFixed(3)}|${p0.toFixed(3)}|${p1.toFixed(3)}`;
    if (key !== meterKey) {
      meterKey = key;
      // moved by transform, so a drifting boss target costs nothing
      good.style.transform = `translateX(${g0 * 100}%) scaleX(${g1 - g0})`;
      perfect.style.transform = `translateX(${p0 * 100}%) scaleX(${p1 - p0})`;
    }
    needle.style.transform = `translateX(${(v.needle * 100).toFixed(2)}%)`;
    const inside = v.needle >= p0 && v.needle <= p1 ? 2 : v.needle >= g0 && v.needle <= g1 ? 1 : 0;
    setClass(meter, 'in-good', inside === 1);
    setClass(meter, 'in-perfect', inside === 2);
  }

  /** Put the rock of the current floor on the stage. */
  function placeRock(v: DigView, drop: boolean): void {
    const run = v.save.run!;
    const mood = moodOf(run.floor);
    scene.setMood(mood);
    scene.setRock(mood, run.boss, run.floor, run.seed + run.floor * 977, 1 - run.rockHp / Math.max(1, run.rockMaxHp), drop);
    shownFloor = run.floor;
    if (run.boss && drop && v.boss) {
      say(v.boss.name, v.boss.text, 3200, 'is-boss');
      sound.ui('introRise');
      window.setTimeout(() => open && sound.ui('introImpact'), 720);
    }
  }

  // ------------------------------------------------------------ strikes
  function strike(): void {
    if (stop !== 'floor' || coaching || blocked() || performance.now() < holdUntil) return;
    if (!engine.dig.strike()) return;
    pop(strikeBtn, 1.07, 220);
  }

  strikeBtn.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    strike();
  });
  strikeBtn.addEventListener('mousedown', (ev) => ev.preventDefault());
  strikeBtn.addEventListener('click', (ev) => ev.detail === 0 && strike());
  scene.stage.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    strike();
  });
  window.addEventListener('keydown', (ev) => {
    if (!open || blocked() || (ev.code !== 'Space' && ev.code !== 'Enter')) return;
    const target = ev.target as HTMLElement | null;
    if (target?.closest('button') && target !== strikeBtn) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (!ev.repeat) strike();
  }, true);

  function onEvent(e: DigEvent): void {
    if (!open) return;
    const v = engine.dig.view();
    const mood = moodOf(e.type === 'floor-clear' ? e.floor : v.save.run?.floor ?? 1);
    switch (e.type) {
      case 'strike': {
        const final = (v.save.run?.rockHp ?? 1) <= 0;
        sfx.swing();
        sfx.hit(e.grade, e.combo, final);
        scene.strike(e.grade, e.damage, e.combo, mood);
        if (e.grade === 'MISS') {
          animate(hearts, [{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '0' }], { duration: 260 });
          animate(screen.querySelector('.dg-pulse')!, [{ opacity: 0.9 }, { opacity: 0 }], { duration: 420 });
        } else if (!final) scene.setDamage(1 - (v.save.run?.rockHp ?? 0) / Math.max(1, v.save.run?.rockMaxHp ?? 1));
        break;
      }
      case 'floor-clear': {
        wait(e.boss ? 1050 : 750);
        sfx.shatter(e.boss);
        scene.shatter(mood, e.boss);
        window.setTimeout(() => {
          if (!open) return;
          const from = centreIn(scene.fx, scene.stage);
          const to = centreIn(scene.fx, haulPill);
          if (e.gained.coins) flyIcons(scene.fx, from, to, coinIcon(), e.boss ? 10 : 6);
          if (e.gained.gems) flyIcons(scene.fx, from, to, gemIcon(), Math.min(8, e.gained.gems * 2));
          if (e.gained.ore) flyIcons(scene.fx, from, to, oreIcon(), 4);
          sound.ui('reward');
          window.setTimeout(() => pop(haulPill, 1.18, 420), 420);
        }, 320);
        break;
      }
      case 'milestone':
        milestone = e.label;
        // the banner is read first, then any new hammer is forged, then the draft
        wait(1900);
        window.setTimeout(() => {
          if (!open) return;
          sfx.milestone();
          say(`Depth ${e.floor} reward!`, e.label, 3000, 'is-prize');
          burst(scene.fx, scene.fx.clientWidth / 2, scene.fx.clientHeight * 0.3, ['#FFD23F', '#FFF4DC', '#FF8AD8'], 34, 160);
        }, 520);
        break;
      case 'collapse':
        wait(1500);
        sfx.collapse();
        scene.quake(18);
        scene.rubble(34);
        break;
      case 'banked':
        sfx.banked();
        break;
      case 'collection':
        wait(2200);
        window.setTimeout(() => {
          if (!open) return;
          sfx.milestone();
          say('Every relic found!', e.label, 3200, 'is-prize');
          burst(scene.fx, scene.fx.clientWidth / 2, scene.fx.clientHeight * 0.3, ['#FF6FD8', '#FFD23F', '#7FE9FF'], 36, 170);
        }, 900);
        break;
    }
  }
  engine.dig.on(onEvent);

  // ------------------------------------------------------------ cards
  function sheet(cls: string, testid: string): HTMLElement {
    card.className = `dg-overlay is-on ${cls}`;
    card.innerHTML = '';
    const box = el('div', 'dg-card', '', testid);
    card.appendChild(box);
    return box;
  }

  function hideCard(): void {
    card.className = 'dg-overlay';
    card.innerHTML = '';
  }

  function showRelics(v: DigView): void {
    const run = v.save.run!;
    const box = sheet('is-draft', 'dig-relics');
    box.appendChild(el('h3', 'dg-banner', 'Choose a relic'));
    let taken = false;
    run.offer.forEach((id, i) => {
      const r = v.relics.find((x) => x.id === id) as RelicDef | undefined;
      if (!r) return;
      const combo = v.combos?.find((c) => c.relics.includes(id) && c.relics.some((x) => x !== id && run.relics.includes(x)));
      const b = button(
        `dg-relic is-${r.rarity.toLowerCase()}`,
        `<span class="dg-relicart">${relicImg(id)}</span><span class="dg-relictext"><em>${r.rarity}</em><b>${r.name}</b><small>${r.text}</small>${
          combo ? `<small class="dg-combo">Combo: ${combo.name}!</small>` : ''}</span>`,
        `dig-relic-${i}`,
        () => {
          if (taken) return;
          taken = true;
          sound.ui(r.rarity === 'EPIC' ? 'celebrate' : 'claim');
          b.classList.add('is-picked');
          box.classList.add('is-taken');
          const at = centreIn(scene.fx, b);
          burst(scene.fx, at.x, at.y, ['#FFF4DC', '#FFD23F', '#7FE9FF'], 24, 130);
          wait(420);
          engine.dig.pickRelic(id);
          if (combo) window.setTimeout(() => open && say(`Combo: ${combo.name}`, combo.text, 2800, 'is-prize'), 500);
        },
      );
      b.style.animationDelay = `${90 + i * 110}ms`;
      box.appendChild(b);
    });
    sound.ui('reward');
  }

  function showChoice(v: DigView): void {
    const run = v.save.run!;
    const next = run.floor + 1;
    const boss = next % 5 === 0;
    const keep = Math.round((v.keptShare ?? 0.25) * 100);
    const prize = v.milestones.find((m) => m.floor === next && !m.paid);
    const box = sheet('is-choice', 'dig-choice');
    box.innerHTML = `<h3 class="dg-banner">Floor ${run.floor} cleared</h3>
      <div class="dg-stake"><small>In your satchel</small><div class="dg-sum">${haulHtml(run.haul)}</div></div>
      <ul class="dg-risk">
        <li class="${run.stability <= 1 ? 'bad' : ''}"><b>${run.stability}</b><span>${run.stability === 1 ? 'miss' : 'misses'} left</span></li>
        <li class="bad"><b>${keep}%</b><span>kept in a cave-in</span></li>
      </ul>
      ${boss ? `<p class="dg-warn">${digImg('relic-skull')}<span>A boss rock waits on floor ${next}</span></p>` : ''}
      ${prize ? `<p class="dg-warn is-prize">${digImg('relic-hammer')}<span>Floor ${next} pays: ${prize.label}</span></p>` : ''}`;
    const lesson = firstDig(v) && !taught('dig-bank');
    if (lesson) {
      box.appendChild(el('p', 'dg-lesson', '<b>Bank it</b> to keep the whole haul, or <b>go deeper</b> for more. A cave-in loses most of it.', 'dig-coach'));
    }
    let chosen = false;
    const row = el('div', 'dg-choices');
    const bank = button('btn btn-gold btn-big can-buy', '<b>Bank it</b><small>Keep it all</small>', 'dig-bank', () => {
      if (chosen) return;
      chosen = true;
      if (lesson) engine.markTip('dig-bank');
      wait(250);
      engine.dig.bank();
    });
    const down = button('btn btn-red btn-big dg-deeper', `<b>Go deeper</b><small>Floor ${next}${run.stability <= 1 ? ' · risky!' : ''}</small>`,
      'dig-descend', () => {
        if (chosen) return;
        chosen = true;
        if (lesson) engine.markTip('dig-bank');
        sound.ui('step');
        hideCard();
        scene.clearRock();
        ride(next);
        engine.dig.descend();
      });
    row.append(bank, down);
    box.appendChild(row);
  }

  function showSummary(v: DigView): void {
    const run = v.save.run!;
    const fell = run.outcome ? run.outcome === 'collapsed' : run.stability <= 0;
    const box = sheet(fell ? 'is-collapse' : 'is-banked', 'dig-summary');
    const lost: DigHaul = run.lost ?? { coins: 0, gems: 0, ore: 0 };
    const kept = haulHtml(run.haul) || '<span class="dg-empty">Nothing</span>';
    box.innerHTML = `${fell ? '' : '<i class="dg-rays"></i>'}
      <h3 class="dg-end">${fell ? 'Cave-in!' : 'Banked!'}</h3>
      <p class="dg-reached">You reached floor <b>${run.floor}</b>${run.floor >= v.save.bestFloor && !fell ? ' · deepest yet!' : ''}</p>
      <div class="dg-stake"><small>${fell ? 'Saved from the rubble' : 'Yours to keep'}</small><div class="dg-sum">${kept}</div></div>
      ${fell && haulHtml(lost) ? `<div class="dg-stake is-lost"><small>Lost below</small><div class="dg-sum">${haulHtml(lost)}</div></div>` : ''}
      ${milestone ? `<p class="dg-warn is-prize">${digImg('relic-hammer')}<span>${milestone}</span></p>` : ''}`;
    // the numbers count up, one after another
    box.querySelectorAll<HTMLElement>('.dg-stake:not(.is-lost) .dg-amt').forEach((amt, i) => {
      animate(amt, [{ scale: '0', opacity: 0 }, { scale: '1.25', opacity: 1, offset: 0.7 }, { scale: '1', opacity: 1 }],
        { duration: 420, delay: 250 + i * 180, fill: 'backwards' });
    });
    const row = el('div', 'dg-choices');
    row.appendChild(button('btn btn-blue btn-big', '<b>To camp</b>', 'dig-camp', () => {
      sound.ui('tap');
      engine.dig.close();
      render('camp');
    }));
    if (v.save.lanterns > 0) {
      row.appendChild(button('btn btn-gold btn-big', `<b>Dig again</b><small>${v.save.lanterns} ${v.save.lanterns === 1 ? 'lantern' : 'lanterns'}</small>`,
        'dig-again', () => {
          engine.dig.close();
          begin();
        }));
    }
    box.appendChild(row);
    if (!fell) {
      window.setTimeout(() => {
        if (!open || stop !== 'over') return;
        const at = centreIn(scene.fx, box);
        burst(scene.fx, at.x, at.y - box.clientHeight * 0.3, ['#FFD23F', '#FFF4DC', '#7CF29C', '#FF8AD8'], 36, 180);
      }, 200);
    }
  }

  // ------------------------------------------------------------ moving between screens
  const RIDE = 700;
  /** Down the shaft, with the next floor's number filling it on the way. */
  function ride(floor: number): void {
    scene.descend(RIDE);
    scene.title(`Floor ${floor}`, floor % 5 === 0 ? 'Something big is waiting' : moodOf(floor).name, RIDE);
    wait(RIDE - 100);
  }

  function render(next: Stop): void {
    endCoach();
    stop = next;
    pending = null;
    screen.dataset.stop = next;
    const v = engine.dig.view();
    campHost.innerHTML = '';
    if (next === 'camp') {
      hideCard();
      milestone = '';
      scene.clearRock();
      scene.setMood(moodOf(1));
      drawCamp(true);
      return;
    }
    syncHud(v);
    syncMeter(v);
    if (next === 'floor') {
      hideCard();
      return;
    }
    scene.setMood(moodOf(v.save.run!.floor));
    scene.clearRock();
    if (next === 'relic') showRelics(v);
    else if (next === 'choice') showChoice(v);
    else showSummary(v);
  }

  function drawCamp(enter = false): void {
    const old = campHost.querySelector<HTMLElement>('.dg-body');
    const at = old?.scrollTop ?? 0;
    const node = renderCamp(ui, engine.dig.view(), camp, {
      close: () => hide(),
      start: () => {
        const phase = engine.dig.view().phase;
        if (phase === 'idle' || phase === 'over') begin();
        else resume();
      },
      redraw: () => drawCamp(),
    });
    if (enter) node.classList.add('is-enter');
    campHost.innerHTML = '';
    campHost.appendChild(node);
    node.querySelector<HTMLElement>('.dg-body')!.scrollTop = at;
  }

  function begin(): void {
    if (!engine.dig.start()) {
      sound.ui('denied');
      render('camp');
      return;
    }
    sound.ui('introRise');
    hideCard();
    campHost.innerHTML = '';
    stop = 'floor';
    screen.dataset.stop = 'floor';
    milestone = '';
    scene.clearRock();
    ride(1);
    shownFloor = 0;
    syncHud(engine.dig.view());
  }

  /** Back to wherever the run stands. */
  function resume(): void {
    const v = engine.dig.view();
    const run = v.save.run;
    if (!run) return render('camp');
    if (run.phase === 'floor') {
      campHost.innerHTML = '';
      stop = 'floor';
      screen.dataset.stop = 'floor';
      hideCard();
      engine.dig.resume();
      placeRock(v, true);
      syncHud(v);
      syncMeter(v);
    } else {
      render(run.phase);
    }
  }

  let resizer: ResizeObserver | null = null;
  const fit = (): void => scene.resize(screen.clientWidth, screen.clientHeight);

  function show(): void {
    if (open) return;
    void preloadSprites('dig/');
    open = true;
    screen.classList.remove('leaving');
    layer.appendChild(screen);
    ui.lock('dig', true);
    fit();
    if (typeof ResizeObserver === 'function') {
      resizer = new ResizeObserver(fit);
      resizer.observe(screen);
    }
    sound.ui('open');
    pending = null;
    holdUntil = 0;
    const phase = engine.dig.view().phase;
    if (phase === 'idle') render('camp');
    else resume();
  }

  function hide(): void {
    if (!open) return;
    open = false;
    if (engine.dig.view().phase === 'over') engine.dig.close();
    resizer?.disconnect();
    screen.classList.add('leaving');
    sound.ui('close');
    endCoach();
    ui.lock('dig', false);
    window.setTimeout(() => {
      if (!open) screen.remove();
    }, reducedMotion() ? 0 : 220);
  }

  document.addEventListener('visibilitychange', () => {
    if (open && document.visibilityState === 'visible') engine.dig.resume();
  });

  /** The countdown after a pause, and STRIKE looking dead whenever it is. */
  function syncLive(v: DigView): void {
    const run = v.save.run!;
    const riding = performance.now() < holdUntil;
    setClass(screen, 'is-between', run.phase !== 'floor' || riding);
    const left = stop === 'floor' && run.phase === 'floor' && !riding && !coaching ? v.resumeIn ?? 0 : 0;
    setClass(ready, 'is-on', left > 0);
    if (left > 0) readyBar.style.transform = `scaleX(${(left / 0.6).toFixed(3)})`;
    else if (counting && !riding) scene.title('GO!', '', 380);
    counting = left > 0;
  }

  return {
    get open() {
      return open;
    },
    get busy() {
      return open && (performance.now() < holdUntil || (stop === 'floor' && engine.dig.view().phase === 'floor'));
    },
    show,
    hide,
    update(dt) {
      if (!open || stop === 'camp') return;
      const halted = blocked();
      if (stop === 'floor' && wasHalted && !halted) engine.dig.resume();
      wasHalted = halted;
      // the needle also runs under the ride down, so arriving costs no pause
      if (stop === 'floor' && !halted && !coaching) engine.dig.tick(dt);
      const v = engine.dig.view();
      const run = v.save.run;
      if (!run) return render('camp');
      const phase = run.phase;
      if (stop === 'floor' && phase === 'floor') {
        // a new rock drops in once the ride down is over
        if (shownFloor !== run.floor && performance.now() >= holdUntil - 330) placeRock(v, true);
        syncHud(v);
        syncMeter(v);
        syncLive(v);
        if (!coaching && performance.now() >= holdUntil && firstDig(v) && LESSONS.some((l) => !taught(l.id))) teach();
        return;
      }
      syncHud(v);
      syncLive(v);
      if (phase === stop) return;
      if (phase === 'floor') {
        stop = 'floor';
        screen.dataset.stop = 'floor';
        hideCard();
        return;
      }
      pending = phase;
      if (performance.now() >= holdUntil && !blocked()) render(pending);
    },
  };
}
