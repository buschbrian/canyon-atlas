# 12. Access rules

**Required if your map states any closure, fee, dog, bicycle or season rule.** A wrong rule can cost someone a fine, a wasted trip or their safety.

## The four rules we follow

1. **Never state a rule without an official source and a date.**
2. **A person reads the source.** A script can tell you a page changed. It can't tell you what the change means.
3. **Every entry has a first and last day.** Nothing stays up by accident.
4. **The page says when rules were last checked**, and asks visitors to confirm once the review date passes.

If you can't keep this up, state no rules. The starter script leaves the map that way: it sends visitors to the land manager's page.

## Add your first rule

Everything goes in `public/access.js`. This example is made up:

```js
const Access={reviewed:'2026-12-23',reviewBy:'2027-03-01',usual:['',''],fees:{},booth:[],
 links:{order:['https://www.example.gov/closure-order','Closure order']},
 periods:[
  {kind:'closed',posted:'2026-12-01',from:'2026-12-15',to:'2027-04-30',source:'order',road:'Upper road closed to vehicles',
   info:'The order closes the road above the gate. Read it for limits.'}
 ]}
```

| Field | What to enter |
|---|---|
| `reviewed` | The day you read every source |
| `reviewBy` | The day the rules must be read again |
| `links` | A short name, then the official address and its label |
| `kind` | `closed` for an order, `announced` for a notice, `works` for expected construction |
| `posted` | The date printed on the notice. Leave it out if there is none |
| `from`, `to` | First and last day. Both count |
| `source` | The short name from `links` |
| `road` | A headline of a few words |
| `info` | One or two plain sentences. Say what the source says and no more |

Dates are written `YYYY-MM-DD`. Periods must be in order and must not overlap. Once `reviewed` is set, the Plan page shows a road access card for the visitor's chosen date.

Change `reviewed` **only** after you have read every source again.

## Rules that repeat

**Millcreek only.** Mill Creek Canyon has rules that depend on the date:

- Dogs may be off leash on eligible trails on odd-numbered days and must be leashed on even days.
- Bicycles may use three upper trails on even-numbered days only.
- The upper road usually closes to vehicles from November 1 until late spring or later.

These come from the Forest Service and Salt Lake County pages linked in Millcreek's `access.js` and `app.js`, last reviewed December 19, 2026. **They are not a pattern to copy.** Few places have rules like them.

The starter script removed them. For your own repeating rules, edit two functions in `public/app.js`:

| Function | What it decides |
|---|---|
| `dayRules(d)` | The rule for a date: season, dogs, bicycles, road |
| `routeAdvice(k)` | What to say on one trail |

Start from the simple versions the starter script wrote. Then add a check for each rule to your tests, including the day before and the day after a change. `tests/check.mjs` has examples in its `assert(day(...))` lines.

## Fees and hours

Millcreek keeps these in `fees` and `booth`. The starter script hides the fee panel. If you want one, copy `entrancePanel()` from the original `public/app.js` and rewrite every sentence. Otherwise link to the official fee page.

## When sources disagree

Agencies update on different days. Show both with their dates. Do not choose a winner. A signed order usually outranks a web notice, so ask the land manager which one applies. Posted signs come first on the ground, and the page should say so.

## A review that works

1. Open every link in `access.js`.
2. Compare each date and sentence with the source.
3. Look for new orders that have no entry.
4. Fix the entries, then set `reviewed` and `reviewBy`.
5. Run the checks and have the change approved.

Review monthly in your changing season and at least every six months. Millcreek's checks fail if the two review dates are more than 190 days apart. [Upkeep](18-upkeep.md) has the calendar.

Next: [Design](13-design.md)
