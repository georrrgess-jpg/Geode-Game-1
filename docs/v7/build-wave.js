export const meta = {
  name: 'v7-build',
  description: 'Carry out work orders: one builder each, a fresh reviewer on each result, then fixes',
  phases: [
    { title: 'Build', detail: 'one builder per work order' },
    { title: 'Review', detail: 'a fresh pair of eyes on each result' },
    { title: 'Fix', detail: 'must-fix findings only' },
  ],
}
// args: { orders: [{ key, rev: 'code'|'art', file }], minutes, extra }
const S = '/tmp/claude-0/s/834942362517/scratchpad/v7'
const RULES = `You work in /home/user/Geode-Game-1 beside other builders who are editing other files at the same moment. Read ${S}/BRIEF.md first and obey its hard rules.
- Touch only the files your order gives you. In shared files make small targeted edits at the named seams, re-reading the lines just before you edit them. Never reformat, never revert someone else's change, never run git commands that write, never build into dist/.
- If tsc or a test fails because of a file that is not yours and changed in the last minutes, wait a minute and try again; if it persists, say so in your report and do not fix it.
- Where an order says "tell the lead", append one line to ${S}/notes/<order name>.md (mkdir -p the folder). Nobody answers there: carry on.
- The machine is busy. One browser at a time, scripts under a minute, Blender previews small. If a page is slow under load, wait longer rather than concluding that the game is broken.
- Look at your own pictures with the Read tool and judge them hard: this has to look like a top mobile game, not a prototype.
- Comments in code explain why, briefly; no names of people or AI models; no em dashes in interface text.
${args.extra || ''}`
const REPORT = { type: 'object', properties: {
  done: { type: 'array', items: { type: 'string' } }, notDone: { type: 'array', items: { type: 'string' } },
  files: { type: 'array', items: { type: 'string' } }, pictures: { type: 'array', items: { type: 'string' } },
  checks: { type: 'string' }, notesForLead: { type: 'string' },
}, required: ['done', 'notDone', 'files', 'pictures', 'checks', 'notesForLead'] }
const VERDICT = { type: 'object', properties: {
  score: { type: 'integer', minimum: 1, maximum: 10, description: 'against the best mobile games' },
  mustFix: { type: 'array', maxItems: 8, items: { type: 'object', properties: { what: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' } }, required: ['what', 'evidence', 'fix'] } },
  niceToHave: { type: 'array', maxItems: 6, items: { type: 'string' } },
}, required: ['score', 'mustFix', 'niceToHave'] }
const file = (o) => o.file || `${S}/orders/${o.key}.md`
const results = await pipeline(args.orders,
  (o) => agent(`${RULES}\n\nYou are the builder "${o.key}". Your complete work order is ${file(o)}: read it, then carry it out in full and check it as it says. Take about ${args.minutes || 60} minutes of work at most; if you must cut, finish fewer things properly. Return the report.`,
    { label: `build:${o.key}`, phase: 'Build', schema: REPORT }),
  (built, o) => built && agent(`${RULES}\n\nYou are an independent reviewer; you did not build this and you edit nothing in the repo. The order was ${file(o)}. The builder reports: ${JSON.stringify(built).slice(0, 6000)}\nCheck the result yourself against the order and against docs/DESIGN_V7.md. ${o.rev === 'art' ? 'Open every finished picture at full size and at game size, judge modelling, light, colour, readability, family resemblance and appeal; compose it with what the game will put on top.' : 'Read the changed code for bugs, edge cases, save safety and per-frame cost, run its tests, and play it in a browser where it has a screen; look at the pictures.'} Take at most 15 minutes. Only list as mustFix what a player would notice or what breaks a rule or could lose data; be specific enough to act on.`,
    { label: `review:${o.key}`, phase: 'Review', schema: VERDICT }).then((v) => ({ built, v })),
  (r, o) => {
    if (!r || !r.v || !r.v.mustFix.length) return r && { key: o.key, ...r, fixed: null }
    return agent(`${RULES}\n\nYou take over the finished work of the builder "${o.key}" (order: ${file(o)}). A reviewer found these things that must be fixed: ${JSON.stringify(r.v.mustFix)}\nNice to have, only if quick: ${JSON.stringify(r.v.niceToHave)}\nThe builder's report: ${JSON.stringify(r.built).slice(0, 5000)}\nCheck each finding first (say so if one is wrong), fix the real ones within the order's own files, and check again the way the order says. At most 25 minutes. Return the report of what is now true.`,
      { label: `fix:${o.key}`, phase: 'Fix', schema: REPORT }).then((fixed) => ({ key: o.key, ...r, fixed }))
  })
return results
