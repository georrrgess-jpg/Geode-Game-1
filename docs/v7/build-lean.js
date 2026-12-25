export const meta = {
  name: 'v7-build-lean',
  description: 'A few work orders, one builder each, then one shared review and one fixer',
  phases: [
    { title: 'Build', detail: 'one builder per work order, four at most' },
    { title: 'Review', detail: 'one reviewer for the whole batch' },
    { title: 'Fix', detail: 'one fixer, must-fix findings only' },
  ],
}
// args: { orders: [{ key }] (4 at most), minutes, extra, skipReview }
const S = '/tmp/claude-0/s/834942362517/scratchpad/v7'
const RULES = `You work in /home/user/Geode-Game-1 beside other builders who are editing other files at the same moment. Read ${S}/BRIEF.md first and obey its hard rules.
- Touch only the files your order gives you. In shared files make small targeted edits at the named seams, re-reading the lines just before you edit them. Never reformat, never revert someone else's change, never run git commands that write, never build into dist/.
- If tsc or a test fails because of a file that is not yours and changed in the last minutes, wait a minute and try again; if it persists, say so in your report and do not fix it.
- Where an order says "tell the lead", append one line to ${S}/notes/<order name>.md. Nobody answers there: carry on.
- Usage is shared with other projects, so be thrifty without lowering the quality of the result: aim for 70 tool calls or fewer. Combine commands into one call. Wait for a render or a test once with one long enough command instead of polling. Read only the parts of files you need and do not read them twice. Take one contact sheet instead of many pictures. No preparatory essays, short report.
- Do the items of your order in the order given. If time runs short, leave the last ones out and list them: a few things finished properly beat many half done. The game must work at every moment.
- Look at your own pictures and judge them hard: this has to look like a top mobile game, not a prototype.
- Comments in code explain why, briefly; no names of people or AI models; no em dashes in interface text.
${args.extra || ''}`
const REPORT = { type: 'object', properties: {
  done: { type: 'array', items: { type: 'string' } }, notDone: { type: 'array', items: { type: 'string' } },
  files: { type: 'array', items: { type: 'string' } }, pictures: { type: 'array', items: { type: 'string' } },
  checks: { type: 'string' }, notesForLead: { type: 'string' },
}, required: ['done', 'notDone', 'files', 'pictures', 'checks', 'notesForLead'] }
const FINDINGS = { type: 'object', properties: {
  mustFix: { type: 'array', maxItems: 12, items: { type: 'object', properties: { order: { type: 'string' }, what: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' } }, required: ['order', 'what', 'evidence', 'fix'] } },
}, required: ['mustFix'] }
const orders = args.orders.slice(0, 4)
if (args.orders.length > 4) log(`Only the first 4 of ${args.orders.length} orders are run`)
const built = (await parallel(orders.map((o) => () => agent(`${RULES}\n\nYou are the builder "${o.key}". Your complete work order is ${S}/orders/${o.key}.md: read it, then carry it out and check it as it says, in about ${args.minutes || 45} minutes. Return the report.`,
  { label: `build:${o.key}`, phase: 'Build', schema: REPORT, effort: 'medium' }).then((r) => ({ key: o.key, report: r }))))).filter(Boolean)
if (args.skipReview) return { built }
const review = await agent(`${RULES}\n\nYou are the one independent reviewer of this batch; you built none of it and edit nothing in the repo. The orders are in ${S}/orders/. The reports: ${JSON.stringify(built).slice(0, 14000)}\nRead the changed code for bugs, edge cases, save safety and per-frame cost; build once to ${S}/build-review and play through the new things in one or two browser runs at 390x745 and 320x568. Take 20 minutes at most. List as mustFix only what a player would notice, what breaks a rule, or what could lose a save.`,
  { label: 'review:batch', phase: 'Review', schema: FINDINGS, effort: 'medium' })
if (!review || !review.mustFix.length) return { built, review }
const fixed = await agent(`${RULES}\n\nYou take over the finished work of this batch (orders in ${S}/orders/). A reviewer found: ${JSON.stringify(review.mustFix)}\nCheck each finding first (say so if one is wrong), fix the real ones, then run npx tsc --noEmit and npx vitest run. At most 30 minutes. Return the report of what is now true.`,
  { label: 'fix:batch', phase: 'Fix', schema: REPORT, effort: 'medium' })
return { built, review, fixed }
