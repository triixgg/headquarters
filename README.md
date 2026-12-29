# Headquarters

One launcher for the PC games you own, with an interface you can rebuild. Windows 10 and 11.

## Install

Download `Headquarters-Setup-x.y.z.exe` from this repository's Releases page and run it. It isn't signed, so Windows SmartScreen may warn the first time: choose More info, then Run anyway. After that it updates itself: it checks a few times a day, downloads in the background, and installs when you close or restart it.

To run from the source instead, install Node.js LTS and double-click `Start Headquarters.bat`. That copy doesn't update itself.

## Release a new version

Raise `version` in `package.json` and push to `main`. GitHub runs the tests, builds the installer and publishes it. Installed copies pick it up from there. The repository must be public for updates to work.

To try the interface without installing anything, open `ui/index.html` in a browser. It uses invented games.

## What it finds

| Store | Installed games | Owned but not installed | How games start |
|---|---|---|---|
| Steam | Yes | Yes, with a free Web API key (Stores panel) | Steam link |
| Epic Games (classic and new launcher) | Yes | Yes, from the launcher's local catalog | Epic link |
| Xbox / Game Pass | Yes | No | Windows app ID |
| GOG | Yes | No | Game's own .exe |
| Ubisoft Connect | Yes | No | Ubisoft link |
| EA app | Yes | No | EA link |
| Battle.net | Yes | No | Battle.net client |
| Anything else | Add a game | - | The file you pick |

The store apps still need to be installed, because they check that you own the game. If a store's own link fails, open the game's details and choose **Start with another file**.

## Hours played

- Steam: from Steam.
- Epic: from the new Epic launcher's local records when it has them.
- Epic hours missing? Manage stores has **Copy Epic report**. It lists Epic's files and field names, without any values.
- **Updates** in the menu lists installed Steam, GOG and Battle.net games that are behind their store's current version, with a button that opens the store. GOG and Blizzard are asked directly; Steam's build numbers come from steamcmd.net (a community service). Only game numbers are sent. Epic, Xbox, EA and Ubisoft don't publish their versions, so those games can't be checked.
- **Item shops** in the menu shows today's Fortnite item shop, from fortnite-api.com (a community service), without the Festival music items. It is only contacted when you open that page.
- Everything else, or when Epic has none: Headquarters times the game while Headquarters is running. If you close the window during a game, it stays in the tray until the game ends. Add earlier hours in the game's details.

The Hours per day chart starts on the day you first run version 0.7, because stores only share running totals.

## Covers

Covers come from files the stores keep on your PC, then from the store's image servers. If a game has none, Headquarters asks Epic's catalog and then searches Steam for the exact title. Those requests contain only the game's ID or name.

## See-through menu

The window is see-through behind the menu, so your desktop shows there. In Customize, Layout: **Behind the menu** switches between your desktop and the theme's own wallpaper. Under Glass, **Tint** and **Blur what's behind** apply to everything see-through, and **Keep text readable** adds tint when your wallpaper needs it. Windows does the blurring, at one strength, and only while its Transparency effects are on. The Background section sets what the main panel shows behind your games: a painted scene, or your own picture, animated GIF or MP4/WebM video (up to 300 MB, played without sound). Headquarters keeps its own copy of the file. **Where it shows** puts your picture behind the whole window, menu included, in place of the desktop. Under Text colors you can color all text, the menu, headings and small text.

## Folders and genres

**Folders** are yours: press + next to Folders in the menu, name it and tick the games. You can also drag a game onto a folder, and right-click a folder to rename or delete it. A game can be in several folders.

**Genres** come from the tags Steam's players give each game. Games from other stores are looked up on Steam by title, so that request contains the game's name. Change a game's genres in its details; your version always wins. Sort by **Genre** to see any page split up by genre.

## Look

Open Customize (Ctrl+,). **Themes** change colors, fonts, menu and cover shape. **Home page style** changes what the home page shows: Overview, Stage, Cinema, Mosaic, Gallery or Index. Any theme works with any home page, and you can edit both and save the result under your own name.

## Keys

| Key | Does |
|---|---|
| Arrows, Enter / controller D-pad, A | Move, open |
| Right-click | Game details, or edit a folder |
| Ctrl+F | Search |
| Ctrl+, | Customize |
| Ctrl+Z | Undo a look change |
| Ctrl+Shift+0 | Reset the look |
| F11 / F12 | Full screen / developer tools |

## Code

- `src/scanners.js`: one function per store. Add a store here.
- `src/probe.js`: the PowerShell query for the registry and Store apps
- `src/tracker.js`: times running games
- `src/genres.js`: looks up genres
- `src/folders.js`: folders in the menu
- `src/art.js`: finds covers online
- `src/main.js`: window, launching, covers, saved data
- `ui/theme.js`: theme format, built-in themes and home pages, validation
- `src/days.js`: works out hours per day from the running totals
- `ui/icons.js`: menu icons and store marks
- `ui/logo.js`: the logo and the word next to it. `ui/icon.ico` is the app icon.
- `ui/glass.js`: painted backgrounds and the liquid glass lens
- `ui/app.js`, `ui/style.css`: the interface

`npm test` runs the tests. `tools/look.js` uses the app with a mouse on a Windows desktop and photographs it; GitHub runs it for `claude/` branches. The bundled fonts, Montserrat and Archivo, are under the SIL Open Font License (`ui/fonts/LICENSE.txt`). Icons are from Lucide (`ui/icons-LICENSE.txt`) and Simple Icons (CC0); store marks belong to their owners. Your data is in `%APPDATA%\Headquarters\headquarters.json`, or `%APPDATA%\Spindle\spindle.json` if you used the app under its old name.
