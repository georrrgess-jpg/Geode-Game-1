export const meta = {
  name: 'v8-rolling',
  description: 'Version 8 orders, each started as soon as its needs are ready: builder, own independent critic, own fixer',
  phases: [
    { title: 'Build', detail: 'one builder per work order' },
    { title: 'Critique', detail: 'an independent critic per order: player eye, art eye, code eye' },
    { title: 'Fix', detail: 'the order is handed on only when its must-fix list is closed' },
  ],
}
// args: { work, orders: [{ key, needs: [key], locks: [file], heavy, note }], heavyMax, max, extra }
const S = args.work
const READ = `Read docs/v8/BRIEF.md and docs/v8/BUILDER.md first and obey them. S in those files means ${S}. ${args.extra || ''}`
const REPORT = { type: 'object', properties: {
  done: { type: 'array', items: { type: 'string' } }, notDone: { type: 'array', items: { type: 'string' } },
  notChecked: { type: 'array', items: { type: 'string' } }, pictures: { type: 'array', items: { type: 'string' }, description: 'paths of the pictures that show the result best' },
  checks: { type: 'string' }, notesForLead: { type: 'string' },
}, required: ['done', 'notDone', 'notChecked', 'pictures', 'checks', 'notesForLead'] }
const FINDINGS = { type: 'object', properties: {
  verdict: { type: 'string' }, score: { type: 'number', description: '1 to 10, 8 = as good as the best art or screen in a polished commercial mobile game' },
  mustFix: { type: 'array', maxItems: 8, items: { type: 'object', properties: { what: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' } }, required: ['what', 'evidence', 'fix'] } },
  later: { type: 'array', maxItems: 5, items: { type: 'string' } },
}, required: ['verdict', 'score', 'mustFix', 'later'] }

// An order can be shared by two builders: { key: 'skins-2a', order: 'skins-2', note: 'your half: ...' }
const doc = (o) => `docs/v8/orders/${o.order || o.key}.md`
const all = args.orders, keys = all.map((o) => o.key)
const state = Object.fromEntries(keys.map((k) => [k, 'waiting']))
const held = new Set(); let running = 0, heavy = 0; const waiting = []
const wake = () => { for (const w of waiting.splice(0)) w() }
const free = (o) => running < (args.max || 8) && (!o.heavy || heavy < (args.heavyMax || 3)) &&
  (o.needs || []).every((n) => !keys.includes(n) || state[n] === 'done' || state[n] === 'lost') && (o.locks || []).every((f) => !held.has(f))

const one = async (o) => {
  while (!free(o)) await new Promise((r) => waiting.push(r))
  running++; if (o.heavy) heavy++; (o.locks || []).forEach((f) => held.add(f)); state[o.key] = 'running'
  const beside = keys.filter((k) => state[k] === 'running' && k !== o.key)
  const start = `Orders start as soon as their needs are ready, not in batches. At this moment these run beside you: ${beside.join(', ') || 'nobody'}; others will start later. The files under "Yours" in your order are locked for you; the "beside you" lines in the order may be out of date. Never change a file you do not own beyond a tiny edit at a named seam. The orders you build on may differ from what your order expects: trust the real code and the notes in docs/v8/notes/. ${o.note || ''}`
  let build = null, review = null, fix = null
  try {
    build = await agent(`${READ}\n\nYou are the builder "${o.key}". ${start}\nYour complete work order is ${doc(o)}: read it, carry it out and check it as it says. Aim to be finished within about 50 minutes; perfection of the first items comes before the last items. Return the report.`,
      { label: `build:${o.key}`, phase: 'Build', schema: REPORT, effort: 'medium' })
    if (build) review = await agent(`${READ}\n\nYou are the CRITIC of the order "${o.key}" (${doc(o)}). ${o.note || ''} You built none of it and change nothing in the repo. You love polished mobile games and are hard to impress; you have read in BRIEF.md what this player asked for. The builder's report: ${JSON.stringify(build).slice(0, 7000)}\n${o.heavy
        ? 'This is mostly art. Look at the finished pictures at the size the player sees and at 3x, side by side with the best art of the game (gold hammer, chest, leviathan, phoenix, Rift Furnace) and with what it replaces, and in a running build where the game already shows them. Judge silhouette, materials, light, colour, detail that reads small, character, cut edges, blur, and whether anyone would want to own it. Also check sizes, file names, anchors and that the module fits its contract.'
        : 'Build once to ' + S + '/build-critic-' + o.key + ' and look at everything new the way the player meets it: 390x745 and 320x568, an early and a late save, film strips for whatever moves, the look of version 7 for comparison. Then read the code of this order (its own files) for bugs, broken contracts, save safety, work per frame, canvases made during play, missing fallbacks, reduced motion, weakened tests and untrue claims.'}\nmustFix: only what the player would notice, what breaks a rule or a later order, or what could lose a save, each with evidence and a concrete remedy. An empty list is right when the work is good. At most 25 tool calls.`,
      { label: `critic:${o.key}`, phase: 'Critique', schema: FINDINGS, effort: 'medium' })
    if (review && review.mustFix.length) fix = await agent(`${READ}\n\nYou take over the finished order "${o.key}" (${doc(o)}) and its files. ${start}\nAn independent critic gave it ${review.score} of 10: ${review.verdict}\nMust fix: ${JSON.stringify(review.mustFix)}\nBuilder's notes: ${JSON.stringify([build.notDone, build.notesForLead]).slice(0, 4000)}\nCheck each finding first (say so if one is wrong), repair the real ones properly, look at the result yourself, then run npx tsc --noEmit and the unit tests that touch it. Return the report of what is now true.`,
      { label: `fix:${o.key}`, phase: 'Fix', schema: REPORT, effort: 'medium' })
  } catch (e) { log(`${o.key}: ${e.message}`) }
  running--; if (o.heavy) heavy--; (o.locks || []).forEach((f) => held.delete(f)); state[o.key] = build ? 'done' : 'lost'
  log(`${o.key} ${state[o.key]}${review ? `, critic ${review.score}/10, ${review.mustFix.length} to fix${fix ? ', fixed' : ''}` : ''}`)
  wake()
  return { key: o.key, build, review, fix }
}
return await parallel(all.map((o) => () => one(o)))
