/** The long aim, in the slot of the way to the next place once there is no next place (aims.ts). It says one thing and
 *  leads to where that is done. Before that, a long quiet stretch has it named once on the goal bar. */
import { MAX_TIER } from '../data/catalog';
import { aimShare, awayText, createAimKeeper, type Aim } from '../game/aims';
import { formatNum } from '../shared/theme';
import type { GameEvent } from '../shared/types';
import { isBuddyId } from '../buddy/roster';
import { buddyPortrait } from '../buddy/portrait';
import { openTitans } from '../titan/uiEntry';
import { spriteImg } from './art';
import { button, pop, setClass, setText, type UiContext } from './dom';
import type { DrawerKind, OpenOptions } from './drawers';
import { mapIcon, trophyIcon } from './icons';
import { RANK, urgent } from './objective';

export interface AimStrip {
  node: HTMLElement;
  /** `dt`: seconds of play. */
  update(dt: number): void;
  handle(e: GameEvent): void;
}

/** Read this often: it is about slow things. */
const LOOK_EVERY = 0.5;
/** Minutes in which only numbers grew, until the bar names the aim. */
const QUIET = 10 * 60;
/** Told from this place on: the first hour has enough to say. */
const TELL_FROM = 4;
/** The Great Geode is spoken of when all coins would be worth this many times more, and not in the first minutes. */
const PRESTIGE_WORTH = 2;
const PRESTIGE_AFTER = 3 * 60;
/** A reached aim stands full for this long. */
const DONE_FOR = 2.4;

/** What makes a stretch of play not empty. */
const isNews = (e: GameEvent): boolean =>
  e.type === 'new-crystal' || e.type === 'unlock-tier' || e.type === 'buddy-hatched' || e.type === 'chapter-prize'
  || e.type === 'titan-woke' || e.type === 'prestige' || e.type === 'buddy-mastery'
  || (e.type === 'radiant' && e.isNew) || (e.type === 'titan-result' && e.newMedal);

export const aimCount = (a: Aim): string => (a.need > 1 ? `${formatNum(a.have)}/${formatNum(a.need)}` : '');

export function createAimStrip({ engine }: UiContext, open: (kind: DrawerKind, opts: OpenOptions, fromKeyboard: boolean) => void): AimStrip {
  const keeper = createAimKeeper();
  let aim: Aim | null = null;
  let done: Aim | null = null;
  let doneFor = 0;
  let quiet = 0;
  let lookedAt = 0;
  let wait = 0;
  let said = '';
  let drawn = '';
  let all = 0; // seconds in which the last place still counts as just opened
  let opened = 0; // how often that was

  const go = (a: Aim, fromKeyboard: boolean): void => {
    if (a.kind === 'record') openTitans();
    else if (a.kind === 'buddy') open('buddies', {}, fromKeyboard);
    else if (a.kind === 'level') open('road', {}, fromKeyboard);
    else open('map', { tier: a.place }, fromKeyboard);
  };
  const face = (a: Aim): Node => {
    if (a.buddy && isBuddyId(a.buddy)) return buddyPortrait(a.buddy, 28);
    return spriteImg(a.place ? `map/${a.place}` : '', '', a.place ? mapIcon() : trophyIcon());
  };

  const node = button('next-strip aim-strip', '<span class="ns-track"><i class="ns-fill"></i><b></b></span><span class="ns-pic"></span>',
    'long-aim', (ev) => { if (aim) go(aim, ev.detail === 0); });
  node.hidden = true;
  const words = node.querySelector('b')!;
  const fill = node.querySelector<HTMLElement>('.ns-fill')!;
  const pic = node.querySelector<HTMLElement>('.ns-pic')!;

  // one line on the bar, once: when the last place opens, and before that when nothing has happened for a good while
  urgent(() => {
    // (under a card or a menu nobody could read it)
    if (!aim || done || performance.now() - lookedAt > 250 || engine.state().unlockedTier < TELL_FROM || (all <= 0 && (quiet < QUIET || !node.hidden))) return null;
    const a = aim;
    return {
      id: all > 0 ? `all-open-${opened}` : `aim-${a.id}`, rank: all > 0 ? RANK.place + 1 : RANK.goal - 0.5, icon: () => (a.place ? mapIcon() : trophyIcon()),
      label: all > 0 ? 'Every place is open' : 'Nearly yours',
      // the aim itself stands right below by then
      text: all > 0 ? 'Now finish what waits there' : awayText(a, engine.state().selectedTier) ?? a.text, ratio: all > 0 ? undefined : aimShare(a), go: () => go(a, false),
    };
  });

  // a prestige that is worth a lot says so on the bench, once a visit
  let calm = 0;
  urgent(() => {
    if (done || calm < PRESTIGE_AFTER || performance.now() - lookedAt > 250) return null;
    const { eligible, multiplier, nextMultiplier } = engine.prestigeInfo();
    const times = nextMultiplier / multiplier;
    if (!eligible || times < PRESTIGE_WORTH) return null;
    return {
      id: 'prestige-worth', rank: RANK.goal - 0.4, icon: mapIcon, label: 'The Great Geode',
      text: `Prestige: coins x${times.toFixed(1)}`, go: () => open('prestige', {}, false),
    };
  });

  function draw(a: Aim, full: boolean): void {
    const count = aimCount(a);
    const text = full ? `${a.text}: done!` : awayText(a, engine.state().selectedTier) ?? (count ? `${a.text}: ${count}` : a.text);
    const key = `${a.id}|${text}`;
    if (key === said) return;
    said = key;
    if (a.id !== drawn) {
      drawn = a.id;
      pic.replaceChildren(face(a));
    }
    setText(words, text);
    fill.style.transform = `scaleX(${full ? 1 : aimShare(a).toFixed(3)})`;
    node.setAttribute('aria-label', full ? text : `Your long aim: ${text}. Go there.`);
  }

  return {
    node,
    update(dt) {
      lookedAt = performance.now();
      quiet += dt;
      all -= dt;
      calm += dt;
      doneFor -= dt;
      wait -= dt;
      // (never over an open rock: the strip makes the header higher, and the whole room is laid out again)
      if (wait > 0 || engine.view().split) return;
      wait = LOOK_EVERY;
      const s = engine.state();
      const shows = engine.costs().nextTier === null;
      const { aim: next, reached } = keeper.look(s);
      aim = next;
      if (reached && shows && !node.hidden) {
        done = reached;
        doneFor = DONE_FOR;
        pop(node, 1.04, 380);
      } else if (doneFor <= 0) done = null;
      const show = done ?? aim;
      if (node.hidden !== (!shows || !show)) node.hidden = !shows || !show;
      setClass(node, 'is-full', !!done);
      if (show && shows) draw(show, !!done);
    },
    handle(e) {
      if (isNews(e)) {
        quiet = 0;
        all = 0;
        if (e.type === 'unlock-tier' && e.tier === MAX_TIER) {
          all = 60;
          opened++;
        }
      }
      if (e.type === 'reset') {
        keeper.reset();
        aim = done = null;
        quiet = calm = 0;
        all = 0;
        said = drawn = '';
      }
    },
  };
}
