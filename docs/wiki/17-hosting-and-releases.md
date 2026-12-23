# 17. Hosting and releases

**Required.** Put the `public/` folder on a web host, with a test site first and a way back.

## Choose a host

Any host that serves plain files over `https://` will work. **Upload only `public/`.**

| Host | Good for | Watch for |
|---|---|---|
| Your city's web server | A city that already has one | Ask for security headers, and `application/octet-stream` for `.bin` files |
| Azure Static Web Apps | What Millcreek uses. The workflows and settings file are ready for it | Free plan: 250 MB for each environment. Our check stops at 80 MB |
| GitHub Pages | A quick public trial | It does not read `staticwebapp.config.json`, so you lose the security headers. **Not verified** with this atlas |
| ArcGIS Online or Hub | Not suitable by itself | You can link to the atlas from a page there |

The settings file `public/staticwebapp.config.json` works only on Azure. It sets which outside addresses the page may contact, blocks other sites from framing the page, and tells browsers to check for a new version. On another host, ask your administrator to set the same headers.

## Simple release (required)

This is enough for a first map.

1. Publish `public/` to a **test address**. Keep `noindex` on, so search engines skip it.
2. Do every check on [page 16](16-testing.md) at the test address.
3. Get approval from the person responsible for the map.
4. Mark the version in Git, for example `git tag v2027.03.01`.
5. Publish the same folder to the public address.
6. Open it on a phone and a computer.

**To go back**, publish `public/` from the last good tag.

## Let search engines find it

The copy for other cities tells search engines to stay away in three places. Change all three only when you launch. Millcreek's own repository has already made these changes.

| File | Change |
|---|---|
| `public/index.html` | Remove `<meta name="robots" content="noindex,nofollow">` |
| `public/robots.txt` | Replace `Disallow: /` with `Allow: /` |
| `public/staticwebapp.config.json` | Remove the `X-Robots-Tag` line |

If you use `tests/check.mjs`, also remove its line that expects `noindex`.

"No index" does not mean private. Anyone with the address can open a test site.

## Automatic release (optional)

The copy has five GitHub Actions workflows. Only `check.yml` runs until you set your addresses:

| File | What it does | For your copy |
|---|---|---|
| `check.yml` | Runs the checks on each pull request | Use as is once `check.mjs` is yours |
| `deploy-staging.yml` | Publishes each merge to `main` to the test site, then compares the site with the commit | Set `STAGING_URL`. Remove the road file step if you have no ride |
| `promote-production.yml` | Publishes one tested commit to the public site when someone starts it by hand | Set `PRODUCTION_URL`. Remove the `--road` check if you have no ride |
| `live-monitor.yml` | Checks feeds and pages every Monday | Change `live.mjs` first. It starts once `PRODUCTION_URL` is set |
| `live-monitor-track.yml` | Opens an issue when the Monday check fails | Use as is |

To set it up on Azure:

1. Create two Static Web Apps, one for testing and one for the public.
2. In GitHub, create the environments `staging` and `production`. Limit `production` to the `main` branch.
3. Store each app's deployment token in its environment: `AZURE_STATIC_WEB_APPS_API_TOKEN_STAGING` for staging and `AZURE_STATIC_WEB_APPS_API_TOKEN` for production.
4. In GitHub, set the repository variables `STAGING_URL` and `PRODUCTION_URL` to your two addresses, with no slash at the end. Change `https://atlas.example` in `tests/live.mjs` too.
5. Merge a small change and watch the test site update.
6. Run **Promote to production** with the full commit ID.
7. Tag the commit in the form `v2027.03.01`. To roll back, run the same workflow with an older tag.

A token lets anyone publish to your site. Keep it only in GitHub's secret storage. Never put it in a file, message or screenshot.

## Storage for road LiDAR (only for the ride)

The ride's files are too many and too large for the site. Millcreek keeps them in Azure Blob Storage.

1. Allow public reading of that one container. Put nothing else in it.
2. In the CORS rule, allow your test and public addresses to use `GET` and `HEAD`.
3. Use a new dated folder for every release. Do not change files in an old one.
4. Replace `your-account` with your storage account in `tools/canyon_mobile.py`, `tools/upload_road.sh`, `tests/corridor.mjs`, `tests/check.mjs` and `public/staticwebapp.config.json`.
5. See the plan, then copy:

```sh
sh tools/upload_road.sh
sh tools/upload_road.sh --go
```

6. Upload **before** you release the page that uses the files. Keep old folders while you might roll back.

You need the Azure command-line tool, signed in with permission to write to the container.

## Before the public launch

- [ ] The `LICENSE` file is still in your copy, and the Sources page is complete
- [ ] The land manager has reviewed the rules and trails
- [ ] Privacy text and contact address are yours
- [ ] Accessibility results are written down
- [ ] A named person owns upkeep
- [ ] You have practiced a rollback on the test site
- [ ] Your records office knows what to keep

Next: [Upkeep](18-upkeep.md)
