/**
 * Keeps the save with the player's claude.ai account when the game runs as an artifact (the `db` and
 * `user` capabilities), with localStorage as the second copy. Anywhere else this does nothing.
 *
 * The one rule: the account copy is never written before it has been read, so a slow or failed read
 * can not replace real progress with an empty workshop.
 */
import { otherCopy, withOther, type OtherCopy } from './merge';
import { SAVE_KEY } from './storage';

export { otherCopy, withOther, withVault } from './merge';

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
  /** Written while the account could not be reached: nobody has compared this copy with it yet. */
  apart: boolean;
}

/** What marks such a copy in the browser. The game itself never sees it. */
const APART = 'apart';
const mark = (json: string, on: boolean): string => {
  try {
    const { [APART]: was, ...save } = JSON.parse(json) as Record<string, unknown>;
    return on || was !== undefined ? JSON.stringify(on ? { ...save, [APART]: true } : save) : json;
  } catch {
    return json;
  }
};

function progress(json: string | null): Progress | null {
  if (json === null) return null;
  try {
    const s = JSON.parse(json) as Partial<Progress>;
    // a clock that ran ahead must not make a copy the newest for ever
    return { totalCracks: Number(s.totalCracks) || 0, lastSeen: Math.min(Date.now(), Number(s.lastSeen) || 0), apart: s.apart === true };
  } catch {
    return null;
  }
}

/**
 * The copy to go on with: the one written last; either may be missing. A browser copy that was begun or played without
 * the account may be a new game beside years of play: then it is the one with more rocks, whatever the clock says.
 */
function newest(local: string | null, account: string | null): string | null {
  const pa = progress(local);
  const pb = progress(account);
  if (!pa) return pb ? account : null;
  if (!pb) return local;
  if (pa.apart && pa.totalCracks !== pb.totalCracks) return pb.totalCracks > pa.totalCracks ? account : local;
  return pb.lastSeen > pa.lastSeen ? account : local;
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
  let theirs: OtherCopy | null = null;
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
        const joined = withOther(picked, otherCopy(picked === current ? account.json : current));
        current = joined && mark(joined, false);
      } else {
        // The game is already running. If the account is further along, leave it for the next visit.
        const far = progress(account.json);
        if (far && far.totalCracks > (progress(current)?.totalCracks ?? 0)) return;
        if (!wiped) theirs = otherCopy(account.json);
        const joined = withOther(current, theirs);
        current = joined && mark(joined, false);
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
        // starting over is meant, so that game does not have to prove itself
        local?.setItem(SAVE_KEY, mark(current, !doc && !wiped));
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
