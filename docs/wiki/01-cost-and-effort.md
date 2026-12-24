# 1. Cost and effort

**Required.** Decide which edition you can build and keep current.

## What it costs to run

The data and software are free. Hosting is the only bill, and a small site can run at no charge.

| Item | Millcreek uses | Price checked December 23, 2026 |
|---|---|---|
| Web host | Azure Static Web Apps. The site is about 53 MB | Free plan: $0. Standard plan: about $9 a month per app |
| Storage for the LiDAR road files | Azure Blob Storage, 169 MB in 566 files | Under 1 cent a month to store |
| Downloads of the road files | About 18 MB for each road mile a visitor rides | First 100 GB a month free across the account, then about 8 to 9 cents a GB |
| Code hosting and release automation | GitHub and GitHub Actions | Depends on your plan |
| Domain name | A subdomain the City already owns | Usually $0 if your city has one |
| USGS, LANDFIRE, NWS, NRCS, Forest Service and OpenStreetMap data | All of them | $0 |

Prices vary by region and change. Check the [Azure Static Web Apps](https://azure.microsoft.com/pricing/details/app-service/static/) and [Blob Storage](https://azure.microsoft.com/pricing/details/storage/blobs/) pages before you budget. The atlas does not depend on Azure. [Hosting](17-hosting-and-releases.md) covers other choices.

The free Static Web Apps plan had these limits when checked: 100 GB of downloads a month, 250 MB for each environment, 2 custom domains and 3 preview environments. The first load is about 12 MB, so 100 GB covers roughly 8,000 first visits.

## What it takes in computer time

Measured on an Apple M6 laptop with 12 cores and 32 GB of memory. The LiDAR times come from file timestamps on one build. Treat them as a rough guide.

| Step | Time | Disk space |
|---|---|---|
| Read elevation from USGS and make the 5 m grid | About 20 seconds | Under 100 MB |
| Build the first map | A few seconds | Under 100 MB |
| Trees from LANDFIRE | About 2 seconds | A few MB |
| Leaf and snow dates from satellites | 1 to 3 minutes, mostly downloading | About 20 MB |
| Slope and route network | About 1 second | A few MB |
| Trees from LiDAR over 97 km² | About 70 minutes, possibly including downloads | About 10 GB of point clouds |
| LiDAR road ride, one edition | About 30 minutes after downloads | About 4 GB of downloads, plus 20 GB of working files |

The Millcreek working folder holds 61 GB because it keeps several editions. Allow 100 GB if you plan to build the LiDAR ride.

## What it takes in staff time

We can't give you a reliable number. The Millcreek repository runs from December 19 to 23, 2026, and the work used AI coding tools. The history does not show the hours spent or the preparation before the first commit.

Plan for these parts, because a script can't do them:

- **Checking trail lines and place locations.** This takes longer than building the map.
- **Reading every closure order, fee page and rule**, then recording its date and link.
- **Reviewing the map with the land manager.**
- **Testing with a keyboard, a screen reader and a real phone.**
- **Upkeep.** See [the calendar](18-upkeep.md). Name a person before you launch.

## Who needs to be involved

| Role | Needed for |
|---|---|
| GIS analyst | Every edition |
| Land manager or parks contact | Access rules and trail review, every edition |
| Someone who can publish to your city's web host | Every edition |
| Legal or records contact | Licenses, privacy text and records rules |
| Someone comfortable editing Python | Only the LiDAR ride |

## Choose your edition

Choose the **first map** if nobody can check rules every month. It states no rules and sends visitors to the land manager.

Choose the **planning map** if a named person will review access rules on a schedule.

Choose the **LiDAR edition** only if the planning map is working, the road has recent dense LiDAR, and someone can adapt Python code.

Next: [Choose your area](02-choose-your-area.md)
