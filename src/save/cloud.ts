/**
 * Keeps the save with the player's claude.ai account when the game runs as an artifact (the `db` and
 * `user` capabilities), with localStorage as the second copy. Anywhere else this does nothing.
 *
 * The one rule: the account copy is never written before it has been read, so a slow or failed read
 * can not replace real progress with an empty workshop.
 */
import { mergeBuddies } from '../buddy/save';
import { mergeChapters, sanitiseChapters } from '../game/chapters';
import { legacyShardFloor } from '../game/balance';
import { mergeForge, sanitiseForge } from '../game/forging';
import { mergeRoadExtra, sanitiseRoadExtra } from '../game/roadExtra';
import type { SaveState } from '../shared/types';
import { mergeTitan, sanitizeTitan } from '../titan/save';
import { mergeVault, sanitizeVault } from '../vault/model';
import type { VaultSave } from '../vault/types';
import { buddiesOf, SAVE_KEY } from './storage';

interface Snapshot {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean };
}
interface DocRef {
  get(): Promise<Snapshot>;
  set(data: Record<string, unknown>): Promise<void>;
}
interface Db {
  collection(path: string): { doc(id: string): DocRef };
}
interface User {
  id(): Promise<string | null>;
}
export interface ClaudeHost {
  use?: (name: string) => Promise<unknown>;
}

type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** At most one account write in this many milliseconds, except when the page is being hidden. */
const WRITE_EVERY = 4000;

let linked = false;
/** True once progress is going to the account. */
export const savingToAccount = (): boolean => linked;

interface Progress {
  totalCracks: number;
  lastSeen: number;
}

function progress(json: string | null): Progress | null {
  if (json === null) return null;
  try {
    const s = JSON.parse(json) as Partial<Progress>;
    return { totalCracks: Number(s.totalCracks) || 0, lastSeen: Number(s.lastSeen) || 0 };
  } catch {
    return null;
  }
}

/** The copy written last; either may be missing. */
function newest(a: string | null, b: string | null): string | null {
  const pa = progress(a);
  const pb = progress(b);
  if (!pa) return pb ? b : null;
  if (!pb) return a;
  return pb.lastSeen > pa.lastSeen ? b : a;
}

type Raw = Record<string, unknown>;
/** What another copy of the save adds to the one being played: never coins or levels, only things that are had once. */
type Sections = Pick<SaveState, 'vault' | 'titan' | 'buddies' | 'forge' | 'chapters' | 'roadExtra'>;

const sectionsOf = (raw: Raw): Sections => ({
  vault: sanitizeVault(raw.vault), titan: sanitizeTitan(raw.titan), buddies: buddiesOf(raw), forge: sanitiseForge(raw.forge),
  chapters: sanitiseChapters(raw.chapters), roadExtra: sanitiseRoadExtra(raw.roadExtra),
});

/** Merges the other copy into the one being played, section by section: nothing is lost and nothing counts twice. */
const mergeSections = (mine: Sections, other: Sections): Sections => ({
  vault: mergeVault(mine.vault, other.vault), titan: mergeTitan(mine.titan, other.titan),
  buddies: mergeBuddies(mine.buddies, other.buddies), forge: mergeForge(mine.forge, other.forge),
  chapters: mergeChapters(mine.chapters, other.chapters), roadExtra: mergeRoadExtra(mine.roadExtra, other.roadExtra),
});

const parsed = (json: string | null): Raw | null => {
  if (json === null) return null;
  try {
    const raw: unknown = JSON.parse(json);
    return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Raw) : null;
  } catch {
    return null;
  }
};

/** The sections of a stored save, or null where there is nothing to speak of. */
export function otherCopy(json: string | null): Sections | null {
  const raw = parsed(json);
  return raw && Object.keys(sectionsOf(raw)).some((k) => raw[k] !== undefined) ? sectionsOf(raw) : null;
}

const amountOf = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);

/** `json`, the save being played, with what only the other copy has. The same text when that is nothing. */
export function withOther(json: string | null, other: Sections | null): string | null {
  const save = other && parsed(json);
  if (!save || !other) return json;
  const mine = sectionsOf(save);
  const before = JSON.stringify(mine); // the merges may hand parts of either on
  const merged = JSON.stringify(mergeSections(mine, other));
  if (merged === before && save.vault !== undefined) return json;
  // A save of version 7 is known by its missing `forge`, which is about to be added: note what its shards were worth
  // first. Without any floor it is older still, and is known by that.
  const floor = save.forge === undefined && save.shardFloor !== undefined
    ? { shardFloor: Math.max(amountOf(save.shardFloor), legacyShardFloor(amountOf(save.lifetimeCoins), true)) } : null;
  return JSON.stringify({ ...save, ...floor, ...(JSON.parse(merged) as Sections) });
}

/** The same for the vault alone. */
export function withVault(json: string | null, other: VaultSave | null): string | null {
  const save = other && parsed(json);
  return save ? withOther(json, { ...sectionsOf(save), vault: other }) : json;
}

function localCopy(): Backend | null {
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

async function readAccount(claude: ClaudeHost): Promise<{ doc: DocRef; json: string | null } | null> {
  const [db, user] = (await Promise.all([claude.use!('db'), claude.use!('user')])) as [Db | null, User | null];
  const id = await user?.id();
  if (!db || !id) return null;
  const doc = db.collection(`data/users/${id}`).doc('save');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const snap = await doc.get();
      const json = snap.data()?.json;
      if (snap.exists) return { doc, json: typeof json === 'string' ? json : null };
      if (!snap.metadata.fromCache) return { doc, json: null };
    } catch (err) {
      console.warn('account save could not be read', err);
    }
    await new Promise((done) => setTimeout(done, 800));
  }
  return null;
}

/** Resolves after `waitMs` at the latest; a later answer still links the account if that is safe. */
export async function openCloudBackend(claude: ClaudeHost, waitMs: number): Promise<Backend> {
  const local = localCopy();
  let current: string | null = null;
  try {
    current = local?.getItem(SAVE_KEY) ?? null;
  } catch {
    // unreadable: the account copy, if any, is all there is
  }

  let doc: DocRef | null = null;
  let written: string | null = null;
  let busy = false;
  let timer = 0;
  let lastWrite = 0;
  let started = false;
  /** What the account copy has, folded into every write of this visit so that none of it can be lost. */
  let theirs: Sections | null = null;
  let wiped = false;

  const push = async (): Promise<void> => {
    window.clearTimeout(timer);
    timer = 0;
    if (!doc || busy || current === null || current === written) return;
    busy = true;
    const json = current;
    lastWrite = Date.now();
    try {
      await doc.set({ json });
      written = json;
      linked = true;
    } catch (err) {
      linked = false;
      console.warn('account save could not be written', err);
    }
    busy = false;
    if (current !== written) schedule();
  };
  const schedule = (): void => {
    if (!doc) return;
    if (document.visibilityState === 'hidden') void push();
    else if (!timer) timer = window.setTimeout(() => void push(), Math.max(0, lastWrite + WRITE_EVERY - Date.now()));
  };

  const link = readAccount(claude)
    .then((account) => {
      if (!account) return;
      if (!started) {
        const picked = newest(current, account.json);
        current = withOther(picked, otherCopy(picked === current ? account.json : current));
      } else {
        // The game is already running. If the account is further along, leave it for the next visit.
        const far = progress(account.json);
        if (far && far.totalCracks > (progress(current)?.totalCracks ?? 0)) return;
        if (!wiped) theirs = otherCopy(account.json);
        current = withOther(current, theirs);
      }
      doc = account.doc;
      written = account.json;
      linked = true;
      schedule();
    })
    .catch((err) => console.warn('account save unavailable', err));

  await Promise.race([link, new Promise((done) => setTimeout(done, waitMs))]);
  started = true;

  return {
    getItem: () => current,
    setItem(_key: string, value: string): void {
      current = withOther(value, theirs) ?? value;
      try {
        local?.setItem(SAVE_KEY, current);
      } catch {
        // full or blocked: the account and memory still hold it
      }
      schedule();
    },
    removeItem(): void {
      // Starting over is meant: nothing from before may be folded back in.
      wiped = true;
      theirs = null;
      current = null;
      try {
        local?.removeItem(SAVE_KEY);
      } catch {
        // as above
      }
    },
  };
}
