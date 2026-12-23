# 14. Accessibility

**Required.** A public map has to work for people who use a keyboard, a screen reader, large text or a small phone.

## The legal date

In the United States, the Department of Justice requires state and local government web content to meet **WCAG 2.1 level AA**. The dates moved in April 2026:

| Your government | Date |
|---|---|
| Population of 50,000 or more | April 26, 2027 |
| Population under 50,000, and special districts | April 26, 2028 |

Sources: the [2024 rule](https://www.federalregister.gov/documents/2024/04/24/2024-07758/nondiscrimination-on-the-basis-of-disability-accessibility-of-web-information-and-services-of-state) and the [April 20, 2026 extension](https://www.federalregister.gov/documents/2026/04/20/2026-07663/extension-of-compliance-dates-for-nondiscrimination-on-the-basis-of-disability-accessibility-of-web), read December 23, 2026. Other duties under the ADA apply now. Ask your attorney or ADA coordinator what applies to you, including any exceptions.

## What the atlas already does

| Need | How it works |
|---|---|
| Keyboard map | Arrow keys pan, plus and minus zoom, Home resets, Enter reads the middle of the map |
| Trails without the map | Every trail is a button in a searchable list |
| Profiles | A slider reads out distance and height |
| Screen reader | Labels on controls, and status messages for map readings |
| Motion | A flyover does not start by itself when the device asks for less motion |
| No 3D graphics | A flat map takes over when WebGL 2 is missing |
| Color alone | Slope and danger levels also have words or numbers |

## What we found

We ran one automated check with Lighthouse on December 23, 2026, on the Millcreek opening page with the avalanche feed turned off.

| Test | Score | Problems |
|---|---|---|
| Desktop | 100 | The gate pin's spoken name leaves out the "Ⅱ" symbol shown on it |
| Phone width | 96 | The same, and some trailhead pins are 17 pixels wide with too little space around them. The guideline used is 24 |

**An automated check finds only some problems.** The repository has no record of a full review by a person. Do not claim that this code meets WCAG 2.1 AA.

## Check your own map (required)

Test the opening page, a trail, a place, a route and the Sources page.

1. **Automated.** In Chrome, open Developer Tools, choose Lighthouse, select Accessibility and run it for desktop and mobile.
2. **Keyboard only.** Put the mouse away. Find a trail, read its profile, set a visit date, build a route from a trail page with **Plan with this**, and close every panel. You should always see where you are.
3. **Screen reader.** Use VoiceOver on a Mac or iPhone, or NVDA on Windows. Do the same tasks.
4. **Zoom.** Set the browser to 200 percent and then 400 percent. Nothing should be cut off or need sideways scrolling, apart from the map.
5. **Contrast.** Text needs 4.5 to 1, or 3 to 1 when large. Controls and map lines need 3 to 1 against what is beside them.
6. **Color.** View the map in grayscale. You should still tell trail types apart.
7. **Motion.** Turn on "reduce motion" and start a flyover. It should wait for you.
8. **Phone.** Use a real one, in sunlight if you can.

Write down who tested, when, with what, and what failed. Test again after design changes.

## Give people another way

A 3D map will not work for everyone. Keep these:

- The trail list, with length, climb and restrictions in text
- The same closure and access facts in text, never only on the map
- A phone number or email address for help, answered by a person
- A link to the land manager's own page

Next: [Offline use](15-offline-use.md)
