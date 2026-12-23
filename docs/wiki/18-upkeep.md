# 18. Upkeep

**Required.** An old map with a confident look is worse than no map. Decide who does this before you launch.

## Calendar

| When | What | Where |
|---|---|---|
| Weekly | Read the result of the live check | `node tests/live.mjs`, or the Monday workflow |
| Monthly in your changing season | Read every rule source and update the review date | `public/access.js` |
| Before each season change | Check the next closure, reopening and hours | `public/access.js` |
| At least every six months | Full rule review | Same |
| Every spring | Walk or ride the main trails. Fix lines and places | `work/`, then [page 6](06-trail-profiles.md) |
| Once a year | Newer elevation, trail, LANDFIRE and LiDAR data | [Page 3](03-find-your-data.md) |
| Once a year | Prices, plan limits and license terms | Pages [1](01-cost-and-effort.md) and [19](19-licenses.md) |
| Once a year | Accessibility tests by a person | [Page 14](14-accessibility.md) |
| When someone reports a problem | Reply, fix, and record what changed | Your issue list |

**Millcreek only:** we review monthly in winter, and before March 15, the spring reopening and November 1.

## What to do when something breaks

| You see | Do this |
|---|---|
| A closure changed today | Update `access.js`, check it, publish. This comes before other work |
| A feed stopped | The page hides it by itself. Check the agency's status, then the address. If it will be out for long, replace it with a link |
| Weather is for the wrong place | Look up the forecast grid again. See [page 11](11-live-feeds.md) |
| "The page changed" | Read that page. Update the rule if needed. Then run `--accept` |
| The review date passed | The site asks visitors to confirm the rules. Do the review now |
| A bad release | Publish the last good tag, then find the cause |
| Someone reports a wrong trail | Hide the trail if safety is involved, then check it |

## Update the data

1. Change the source file in `work/`, not `public/data.js`.
2. Run `python starter/make_base.py`.
3. If you use the planner, run `python -B tools/outdoors.py work` and read the joins again.
4. If trees changed, run `python -B tools/forest.py pack` before the planner.
5. Run the checks, look at the map, and update dates on the Sources page.

**Do not run `new_area.py` again.** It works only on a fresh copy.

Keep `work/` backed up somewhere safe. Git ignores most of it, so a lost laptop would take it along.

## Take updates from Millcreek

Your copy has changed many of the same lines, so Git will report conflicts. Read what changed and copy over the parts you want. A fix to old readings, saved copies or security settings is worth the effort. Test it as if it were your own change.

Three.js, the 3D library, is stored in `public/` as version r188, with no updates by itself. Replace it only for a reason. If you do, update both files, the hashes in `tests/check.mjs` and the Sources page.

## Hand it over

Write one page that says:

- Where the code, site, storage and domain are, and who can sign in
- Who approves a release
- Where the source files and permission emails are kept
- The next review date

## If you can't keep it up

1. Set `reviewed`, `reviewBy`, `links` and `periods` back to empty. The page then states no rules.
2. Turn off the feeds nobody checks.
3. If that is still too much, replace the site with one page that links to the land manager. Remove the old copy.

People may still have a copy saved on their phones. Their page keeps the old review date and asks them to confirm.

Next: [Licenses](19-licenses.md)
