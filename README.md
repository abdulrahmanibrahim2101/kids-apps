# Kids Apps

**Open Doodle Studio: https://abdulrahmanibrahim2101.github.io/kids-apps/drawing-studio/**

To put it on the tablet: open that link in Chrome, tap the three dots, then **Add to Home screen** (or **Install app**). It then opens full screen and works without internet. Updates arrive on their own when it is opened with internet.

What is done and what is next: [docs/collab/PLAN.md](docs/collab/PLAN.md). Work waiting for the owner is under **Pull requests**.

Home-made apps for the tablet: no ads, no paywalls, no links out, no tracking.
Each app is a small web app (HTML + JavaScript) in its own folder. Once it's on the
tablet, it works offline and opens full screen like a normal app.

| App | Folder | What it does |
|---|---|---|
| Doodle Studio | `drawing-studio/` | Step-by-step "learn to draw" lessons, coloring pages, free drawing, and a gallery of saved pictures |

## Doodle Studio

- **Learn to Draw**: each step animates the next lines in blue, and she traces over them. Steps can be read aloud. At the end she colors it in with the paint bucket, and chooses whether the picture keeps the dark outlines or only her own lines. Butterfly also has **Let me try**: fewer hints, her own choices, and a Help button that plays the example.
- **Coloring**: every lesson doubles as a coloring page. The paint bucket stays inside the lines.
- **Free Draw**: crayon, rainbow brush, paint bucket, eraser, 4 sizes, 18 colors plus a color picker, and undo.
- **My Pictures**: saved drawings stay on the tablet. She can reopen one and keep drawing.
- **Grown-ups** (top-right lock, behind a multiplication question): choose which pictures she can see in Learn and Coloring, turn the voice and sounds on or off, download or delete saved pictures.

### Adding or changing lessons
Open `drawing-studio/lessons.js`. The comment at the top explains the format. Each lesson
is a list of steps, and each step is one sentence plus the lines to draw on a
1000 × 750 sheet. Copy an existing lesson and change the numbers. After editing, bump
`VERSION` in `drawing-studio/sw.js` (e.g. `doodle-v2`) so the tablet picks up the change.

## Putting it on the Samsung tablet

The app has to be served from a web address once. After that it works offline.
The free, simple option is **GitHub Pages**:

1. Make a GitHub account and create a **public** repository (free Pages needs a public repo; that's fine, because nothing personal is in the code, and her drawings never leave the tablet).
2. Upload this folder's contents (or push this git repo) to it.
3. In the repo: **Settings › Pages › Source: Deploy from a branch**, branch `main`, folder `/ (root)`.
4. After a minute it's live at `https://<your-username>.github.io/<repo-name>/drawing-studio/`.
5. On the tablet, open that link in **Chrome**, tap **⋮ › Add to Home screen** (or **Install app**).
6. Optional: in the tablet's Settings, search for **Pin app**. Pinning keeps her inside the app until you unpin it.

Her drawings are saved on the tablet itself (in the browser's storage for this app),
never uploaded anywhere. Use **Grown-ups › Download all** to keep copies.

## Trying it on a computer
```
cd kids-apps
python3 -m http.server 8000
# open http://localhost:8000/drawing-studio/
```
