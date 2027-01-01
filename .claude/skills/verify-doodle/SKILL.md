---
name: verify-doodle
description: Prove a change to Doodle Studio or its Paint Studio works, by running the right test groups and using the screen the way a child would. Use before saying any change in drawing-studio/ is done, when someone names a button or screen and you need to find it, or when a screen is added or changed.
---

# Verify Doodle Studio

1. Find the changed screen in the map below.
2. Run `tests/run.sh rules`, then the group in its row. Each group starts its own server. Browser groups need Playwright with Chromium; if it is missing, push the branch and read the result on the pull request instead of installing it.
3. Use the screen yourself. Serve the repository with `python3 -m http.server 8000` and open `http://localhost:8000/drawing-studio/`. Use real pointer input, not calls into the code.
4. Report what was run, what was seen (a screenshot of the action and of its result), and what was not checked.
5. Stop the server you started.

A browser on a computer does not prove pen pressure, a resting hand, speed on the tablet, or an update on the installed app. List those for the owner to try.

## Map

`#` names are ids in the page. Every screen is a section of `index.html` with one visible at a time, except the Paint Studio, which is `atelier.html`.

| What the child sees | How to get there | Test group | What has gone wrong, or misleads |
|---|---|---|---|
| Home, five cards | Opening page | `phone` | The Paint Studio card is missing if a grown-up switched it off |
| Learn to Draw | `[data-go=learn]`, then `.lesson[data-id=fish]` | `butterfly`, `autosave` learn | Only Butterfly first asks "Show me" or "Let me try" (`#routes`) |
| Butterfly, "Let me try" | As above, then `[data-route=try]` | `butterfly` | Help draws on the top sheet (`#lineC`) and must leave her marks (`#drawC`) alone |
| Coloring | `[data-go=color]`, then a picture | `leaks`, `autosave` color | A gap in an outline floods the page. Choosing outlines counts as unsaved work |
| Free Draw | `[data-go=free]` | `autosave` free | |
| Save, and the unfinished picture | `#save`; close the page halfway and reopen | `autosave` | "Saved" may only show once it is stored. A save must never overwrite another picture |
| My Pictures | `[data-go=gallery]`, then `.artbtn` | `autosave`, `atelier` reopen | Deleting a picture also deletes its layers. Test with a second window saving at the same moment |
| Grown-ups | `#openParent`, type the answer, press **OK** | `atelier` door | Typing the answer alone does nothing. The question changes each time |
| Paint Studio: brushes and paint | Home card, or `atelier.html` | `atelier` paint, brushes, speed | |
| Paint Studio: fingers, pen, zoom | Two touches on `#stage` | `atelier` hand | The most mistakes of any screen. Try: a pen arriving mid-pinch, a third finger, a resting hand, Save or Pick during a touch |
| Paint Studio: layers | `#layersBox` | `atelier` layers, reopen | Hidden layers must survive saving and reopening |
| Paint Studio: colors and tray | `#colorBox`, `#trayBox` (starts closed) | `atelier` color | A pinch must not count as using a color. Two windows must not erase each other's kept colors |
| Paint Studio: pages, light, panel | `#sheetBox`, `#lookBox` (starts closed) | `atelier` page, fine, light, panel | Shapes that cross the sheet's edge leave slivers nobody can paint |
| Duo connection test (grown-ups, not in the app) | `duo-trial.html` | `duo`, `service`, `trial` | Every early exit must clean up what it left on the service |
| Updating an installed tablet | Any change to a file in `FILES` | `rules`, `butterfly` update | The browser keeps serving its saved copy until `VERSION` changes, so your own edit can look as if it did nothing. Use a private window |

## Keep it true

Change the row in the same pull request as the screen. When a reviewer or the owner finds a mistake, add it to the last column if someone could make it again, and a check to the test group if a machine can catch it.
