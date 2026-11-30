# GOCARMO Ride

GOCARMO Ride is a modified version (a fork) of **OpenRadlr**, the open-source
indoor-cycling game.

| | |
| --- | --- |
| Fork name | GOCARMO Ride |
| Maintainer of the fork | GOCARMO (gocarmo.com) |
| Based on | OpenRadlr, <https://github.com/Lethonium/OpenRadlr>, at commit `2b09a79` (`2b09a79b34b8fb0d2f7c81d3a7acb150b8e23190`) |
| Copyright of the original | © The OpenRadlr contributors |
| Copyright of the changes made by this fork | © 2026 Gonçalo Carmo, AGPL-3.0-or-later |
| Modified from | 12.11.2026 (2026-11-12) |
| Source code of this fork | <https://github.com/rgvduarte/carmo/tree/gocarmo-ride> |
| GOCARMO artwork (added by this fork) | © Gonçalo Carmo, CC BY-SA 4.0; the name and the use as a brand are reserved (see "The GOCARMO name and symbol") |

The original authors wrote OpenRadlr; GOCARMO maintains the changes listed
below and nothing else. This fork is not the official OpenRadlr and is not
endorsed by its authors.

## Licences (unchanged)

- **Code**: GNU Affero General Public License, version 3 or (at your option)
  any later version (AGPL-3.0-or-later), see [LICENSE](LICENSE). The changes
  of this fork are under the same licence. The 3D world, riders and vehicles
  are drawn by code and fall under it too.
- **Upstream artwork**: Creative Commons Attribution-ShareAlike 4.0, see
  [ASSETS-LICENSE.md](ASSETS-LICENSE.md). "Artwork © The OpenRadlr
  contributors, CC BY-SA 4.0", <https://github.com/Lethonium/OpenRadlr>,
  unchanged; kept in `docs/assets/` only, where the original's README
  (`README-upstream.md`) shows it. The game uses none of it.
- **Name and logo of the original**: see [TRADEMARKS.md](TRADEMARKS.md). A fork
  must have its own name and icon, and may say what it is based on. That is why
  this fork is called GOCARMO Ride and shows "based on OpenRadlr" in its About
  dialog.

`LICENSE`, `ASSETS-LICENSE.md`, `TRADEMARKS.md` and every copyright notice are
kept as upstream wrote them.

What this fork adds has its own notices: the GOCARMO artwork (see "The
GOCARMO name and symbol") and the fonts (see "Third-party material added by
this fork").

## Where the credits show in the game

Start screen, foot of the page: "Privacidade" / "Privacy", "Sobre" / "About"
and, beside them, a direct link "Código-fonte" / "Source code". Ride menu: Settings → "About" →
"Credits and licences", with the same direct link beside the button. Both
buttons open the same dialog: fork name, maintainer, "based on OpenRadlr,
© The OpenRadlr contributors, AGPL-3.0-or-later licence", that it is a
modified version of which commit and since when, who holds the copyright of
the changes, that it is not the official
OpenRadlr, what a rider may do with it (use, change, share, under the GNU
AGPL version 3 or later), no warranty, and links to this fork's source code,
to the original project, to the licence text and to this notice.

- The source link points at the commit of the running build when the build
  knows it (`client/public/js/build.js`, written by the Dockerfile from the
  build argument `OPENRADLR_BUILD_SHA`, or from Render's `RENDER_GIT_COMMIT`
  when the first is not given; a deploy without Docker must write that
  file), else at the branch `gocarmo-ride`
  (`client/public/js/view/about.js`). Every deploy path passes the commit:
  see `docs/gocarmo-deploy.md`, "The source link and the build label".
- The licence and this notice are served with the game:
  `client/public/LICENSE.txt` and `client/public/NOTICE.txt` are copies of
  `LICENSE` and `NOTICE.md` (a test keeps them identical; copy again after
  every edit of this file). The Docker image also carries `LICENSE` and
  `NOTICE.md` in `/app`, and its labels name the source repository and the
  licence.
- The dev-only model gallery (`client/public/gallery.html`) carries the source
  link too.

## Changes made by this fork

Keep this list up to date with every change.

### 12.11.2026 — client skin (`client/`)

- **Name**: every name shown to riders says "GOCARMO Ride" instead of
  "OpenRadlr": page title, description, web app manifest (`GOCARMO Ride`,
  short `GC Ride`), the header and HUD wordmark, all texts in
  `js/i18n/en.js` and `js/i18n/de.js`, the ride photo watermark, the summary
  card, the names of rides sent to Strava, the creator field and the file
  names of exported rides and photos (`gocarmo-ride-…`), the device
  diagnostics report, and the start/finish arch in the 3D world ("GOCARMO").
  The name lives in one place, `js/brand.js`. Storage keys, the app URL
  scheme, protocol fields, environment variables and file names inside the
  repository keep their upstream names.
- **Logo and icons**: the lemon brand mark and app icons in
  `client/public/icons/` are replaced by GOCARMO's sun-and-moon symbol and a
  "GOCARMO Ride" lockup (same pixel sizes; plus `favicon.svg`,
  `gocarmo-ride.svg`, `gocarmo-ride-stacked.svg`), since moved to
  `client/public/brand/` (see below). No upstream image file is used by the
  client any more.
- **Golden lemons**: the collectible that upstream draws as a lemon (its
  mascot) is drawn as a golden sun, in the 3D world
  (`js/view3d/lemonModel.js`) and on the 2D map (`js/view/rideMapView.js`),
  and its texts say "golden sun". The game rule is unchanged, and so are the
  internal names (`lemons.js`, storage key).
- **Look**: the colours in `styles.css` follow gocarmo.com: near-black
  surfaces, off-white text, gold (`#e6b450`) as the accent with dark text on
  it, the rider's own marker and jersey in gold, 14 px corners. Pending and
  warning states moved from yellow to orange so they are not read as the
  accent; danger, climb, sprint, human, bot and zone colours are upstream's.
  Titles and numbers are set in Anton, text in Inter, code in JetBrains
  Mono, all served from `client/public/fonts/` (no request to a font
  service). In the 3D world: the start arch, the halfway banner, the picked
  route's highlight on the island and the café's awning, parasols and sign
  are gold where upstream has its orange; the studio's neon is cream and
  gold; the bot team "zitrone" rides in lime and "kreide" lost its warm tint
  (both sat on the hue of the rider's gold); the studio instructor is called
  "Coach Sol" (upstream: "Coach Lemon").
- **Portuguese**: new locale `js/i18n/pt.js` (European Portuguese, every key
  of `en.js`), offered in the language selector and picked for browsers set
  to any Portuguese; English and German stay. `intlLocale()` in
  `js/i18n/i18n.js` makes numbers, dates, plurals, the page language and the
  coach's voice follow `pt-PT`.
- **About dialog**: `js/view/about.js`, markup in `index.html`, texts under
  `about.*` in the three dictionaries.
- **Pixel font**: glyphs `C` and `G` added (`js/view3d/pixelFont.js`), needed
  to write the arch.
- **Summary card**: its legend ("Power", "Elevation") is in the rider's
  language (new key `photos.stat.elevation`).
- **Tests** (`client/test/`): expectations that named "OpenRadlr", the old
  file names, the old colours or two languages follow the changes above;
  new `i18nPortuguese.test.js`.

### 12.11.2026 — after the brand and licence reviews

- **Repository**: `README.md` is this fork's own; upstream's README is kept
  unchanged as `README-upstream.md`. Removed, because they act on upstream's
  repository and people: `.github/CODEOWNERS` and the workflows
  `release-please.yml`, `dependabot-auto-merge.yml`, `scorecard.yml`.
- **Logo files moved**: GOCARMO's icons and lockups are in
  `client/public/brand/` (was `client/public/icons/`, the folder
  `ASSETS-LICENSE.md` lists for upstream's artwork). Upstream's `brand-mark.png`
  slot is gone; the apple touch icon uses the composition of the 192 px icon.
  The web app manifest is described in Portuguese.
- **Licence items in the client**: the source link, the licence wording
  ("or later"), the served copies of the licence and of this notice, the
  credit for the map data of one route (see "Third-party material"), as
  described under "Where the credits show in the game".
- **Look**, closer to gocarmo.com (`styles.css`): titles in Anton, slanted
  and upper case; small labels in JetBrains Mono; the main button is a pill
  and stays the only gold fill, what is switched on is off-white; no blue or
  orange glow on the start page; neutral near-black surfaces where upstream's
  were blue-grey; the start page's text on a darker veil; the map's sea
  darker (`js/view/rideMapTheme.js`). On a phone: the numbers of the paddle
  ride on a dark card, the gym workout's boxes no longer overlap, a small
  lockup at the foot of the cockpit.
- **Phone paddles**: the letters on the paddles and the tap rate are
  translated (new keys `ride.paddleLetterLeft`, `ride.paddleLetterRight`,
  `ride.paddleRate`); the leftover yellow is gold.
- **Photos and summary card** (`js/view/photos.js`): the lockup instead of a
  text line, the route in Anton, labels in mono, the site's colours, Anton
  never asked for in bold, an upright layout for phone photos, the app's name
  once (`withServer` in `js/brand.js`, also for the finish dialog).
- **Events** (`js/view/events.js`): the server's own English names
  ("Group ride · …", "Race · …") are shown in the rider's language; an
  organiser's own name is kept; the emoji in front of the names are gone. The
  count of phone riders in the server line is a translated text (new key
  `menu.server.withPhones`).
- **3D world**: the start/finish arch is a near-black band with gold edges
  and the lockup drawn from its outlines (`js/view3d/gocarmoMark.js`,
  `markBeam` in `banners.js`, `world.js`, both biomes); the collectible sun is
  a flat disc with eight rays that faces the rider (`lemonModel.js`,
  `view3d.js`); the rider's own jersey is lifted so it reads as the page's
  gold under the world's light (`jerseyTint` in `view3d.js`); in the studio
  the instructor rides in cream, is named in the rider's language (new key
  `studio.coachName`) and has no "coach" badge.
- **Portuguese wording**: countdowns say "daqui a …", "simulador" and "D+"
  are used throughout, shorter paddle hints, the community line and the
  events text reworded.
- **Tests**: `events.test.js` follows the change above; new
  `gocarmoRide.test.js` (source link, licence copies, credits, logo folder,
  symbol, event names, arch lockup, sun).

### 12.11.2026 — repository, image and deploy files

- **Removed**: `landing/` (the original's marketing site) and `app/` (its
  native iOS and Android wrapper, with the original's app id and icons).
  GOCARMO Ride ships neither. Both are unchanged in the original repository:
  <https://github.com/Lethonium/OpenRadlr/tree/2b09a79b34b8fb0d2f7c81d3a7acb150b8e23190>.
  With them went the `landing` service of `docker-compose.yml`, the landing
  block of `deploy/Caddyfile` and the landing settings of `.env.example`.
- **`.github/`**: nothing of the original's automation is left. Removed, in
  addition to the files named above: `dependabot.yml`, the issue templates
  (their links sent reports to the original project) and the pull request
  template. `ci.yml` became `ride-ci.yml`: it runs on pushes to
  `gocarmo-ride` only, and builds and checks the Docker image without
  publishing it. New: `ride-deploy-fly.yml`, which deploys to Fly.io only
  when the repository variable `RIDE_DEPLOY` is `fly`.
  `release-please-config.json`, `.release-please-manifest.json` and
  `version.txt` are kept unchanged; no workflow uses them.
- **Docker image** (`Dockerfile`, `.dockerignore`): the image carries
  `LICENSE` and `NOTICE.md` and labels with its source and licence; the
  build label can come from Render's `RENDER_GIT_COMMIT`; the default server
  name is "GOCARMO Ride". The build stage, the user and the entry point are
  the original's.
- **Docker Compose** (`docker-compose.yml`, `.env.example`): default name
  "GOCARMO Ride"; the settings this fork adds reach the container; so do the
  paddle, studio, events and AFK settings, which the original listed in
  `.env.example` but did not hand to the container.
- **New deploy files**: `render.yaml` (Render, the free pilot), `fly.toml`
  (Fly.io), `deploy/gocarmo.env.example` (a VPS with Docker Compose and
  Caddy), `deploy/check-image.sh` (checks a built image).
- **New documents**: `docs/gocarmo-deploy.md`, `docs/README.md` (which pages
  are the original's). `Makefile` and `deploy/Caddyfile`: one message and the
  comments name the fork.

### 12.11.2026 — server (`server/`)

The original's server is modified too. What changed, each with the reason,
is described in `docs/gocarmo-server-settings.md`; in short:

- **Shown by another site, read by another site** (`headers.rs`, `http.rs`,
  `config.rs`): new setting `OPENRADLR_FRAME_ANCESTORS` lists the sites that
  may show the game in a frame (unset: forbidden, as in the original). Pages
  on the origins of `OPENRADLR_ALLOWED_ORIGINS` may now also read the four
  public JSON routes (`/api/info`, `/api/route`, `/api/map`, `/api/studio`)
  from another origin; both lists are checked when the server starts.
- **Client address behind a hosting platform** (`guard.rs`, `http.rs`): new
  setting `OPENRADLR_CLIENT_IP_HEADER` names the header in which the
  platform's proxy reports the visitor's address; the limit of connections
  per address counts by it.
- **Clients that stop reading** (`runtime.rs`, `connection.rs`, `protocol.rs`,
  `app.rs`): a state snapshot that a client has not read yet is replaced by
  the next one instead of being queued, a write without progress for 20 s
  closes the connection, and the new setting `OPENRADLR_SEND_BUFFER_BYTES`
  bounds the kernel's buffer per connection. A client that keeps up gets the
  same messages in the same order as before.
- **`/internal/metrics`** (`http.rs`, `guard.rs`): no longer open to
  everyone. With the new setting `OPENRADLR_METRICS_TOKEN` it asks for that
  token; without it only the machine itself may read it.
- **Name** (`lib.rs`, `auth.rs`, `config.rs`, `obn/link.rs`, `app.rs`): the
  server calls itself "GOCARMO Ride" where it called itself "OpenRadlr": its
  default name, the `User-Agent` of its requests to Strava, and its `hello`
  to an OpenBikeNet server, whose app id now comes from the new setting
  `OPENRADLR_OBN_APP_ID` (no default; the original sent its own id).
- **Strava** (`strava_api.rs`, `auth.rs`, `strava.rs`, `http.rs`): an
  uploaded ride is described as "GOCARMO Ride: <address of the server>", and
  its file name and upload id start with `gocarmo-ride`. A login that Strava
  no longer accepts is forgotten and answered with `not_connected` instead of
  "try again". `/api/me` answers `204` to a browser that never signed in
  (the original: `401`). `/api/info` says whether Strava's limit of athletes
  still holds for the server's Strava application, from the new setting
  `OPENRADLR_STRAVA_LIMITED`.
- **Tests** (`server/crates/server/tests/`): new `hosting.rs`,
  `stalled_client.rs` and `strava_flow.rs`; `websocket_flow.rs` and
  `openbikenet.rs` follow the changes.
- Not changed: the simulation (`server/crates/sim/`), the messages between
  the game and the server, the names of the original's settings, of the
  binary, of the cookies and of the database file.
  `server/Cargo.lock` is the original's: no library was added (one more
  feature of `tower-http`, which was already there).

### 12.11.2026 — client, second round (`client/`)

- **Inside a frame** (`js/util/frame.js`, `main.js`, `styles.css`): when
  another page shows the game in a frame, links that would replace the game
  open in a new tab, the Strava sign-in opens in a tab of its own, a
  full-screen control shows where the frame allows it, and copying and
  sharing fall back to plain text or a download. With the tab to itself the
  game behaves as before.
- **Name sent to devices**: OpenBikeControl controllers are told the app id
  `gocarmo-ride` (`APP_ID` in `js/brand.js`; the original sends its own).
- **Privacy text**: a dialog of the game's own (`index.html`,
  `js/view/about.js`, keys `privacy.*` in the three dictionaries), opened from
  the foot of the start screen and from the About dialog. It says what the
  server receives and keeps, what stays in the browser, and what Strava gets.
  The original links an operator's policy only; that link is kept inside the
  dialog.
- **Licence items**: the model gallery takes its source link from the same
  helper as the game; the About dialog links OpenStreetMap's copyright page
  and states the licence of the GOCARMO artwork (new
  `client/public/brand/README.md`).
- **Studio and phone riders**: the instructor's cues are shown and spoken in
  the rider's language (`js/studio/cueText.js`; the server still sends them
  in English); the phone emoji next to phone riders is a drawn icon; texts
  that sat on a light background are readable (paddle ride, start screen on
  a phone held sideways).
- **End of a ride** (`js/ride/finishPlan.js`, `main.js`, `index.html`,
  `js/view/stravaUploadView.js`, `js/net/strava.js`): the finish dialog puts
  one way in front, sending to Strava from the game or the `.fit` file with
  the two steps to upload it by hand, and says why; a ride finished on the
  simulated trainer or the phone paddles is not sent to Strava, as in the
  original. Going to Strava's sign-in and back keeps the finished ride, and
  a ride saved in the browser can still be sent or downloaded from the start
  screen after a reload.
- **Ride image** (`js/view/rideCardModel.js`, `js/view/rideCard.js`): one
  image per ride, upright (1080 × 1350) or wide (1600 × 900), with the route
  on a map, the profile with the power, the time in power zones and up to
  twelve numbers. It replaces the summary card of the entries above. The
  rider saves or shares it; nothing sends it anywhere.
- **Strava's rules** (`docs/gocarmo-strava.md`): connecting is Strava's own
  "Connect with Strava" button (see "Third-party material added by this
  fork"); the original's hand-drawn Strava mark and its buttons in Strava's
  orange are gone; links to Strava read "View on Strava"; an empty rider name
  is no longer filled in from the Strava account. On the start screen the
  offer to connect comes after "How are you riding?" (where the server asks
  for Strava it still leads), and says so while Strava limits the accounts
  of the server's application.
- **Ride files**: a `.fit` file names the program that wrote it
  (`product_name` "GOCARMO Ride" in `file_id`, `js/ride/fitFile.js`), as the
  `.tcx` and `.gpx` files already did.
- **Asking the server less often** (`js/net/infoPoll.js`): the start screen
  asked `/api/info` every 5 s for as long as the tab was open; it now asks
  every 30 s, only while the tab is visible and in use. During a ride: every
  30 s (the original: 10 s).
- **Build label**: the foot of the start screen shows the first seven
  characters of the commit; the source link keeps all of it
  (`js/view/startMenu.js`).
- **Tests**: new `frame.test.js`, `finishPlan.test.js`, `rideCard.test.js`,
  `rideCardModel.test.js`, `stravaRules.test.js`, `infoPoll.test.js`; more in
  `gocarmoRide.test.js` (privacy, logo licence, source links, cues); others
  follow the changes above.

### 12.11.2026 — after the publication reviews

- **History**: the branch's history starts with the original project's own
  commits (up to `2b09a79`, with their authors); the fork's changes follow.
  Before, the original's code came in as one commit of the fork's committer.
- **Credits that leave the game**: the ride image and the ride photos of
  Lanzarote Lava 180 carry the OpenStreetMap and Copernicus notice
  (`ROUTE_DATA_CREDIT` in `js/view/rideCardModel.js`, `js/view/rideCard.js`,
  `js/view/photos.js`); the Copernicus notice is its owners' wording for
  adapted data, word for word, in the About dialog too.
- **Tools**: `client/tools/make-arch-mark.cjs` writes
  `js/view3d/gocarmoMark.js` from the lockup (the file says so, and how to
  run it). It is not part of the image.
- **Repository**: the README says where security reports go, that only this
  branch is under these licences, and that the product names the game
  mentions belong to their owners (also in the About dialog, key
  `about.marks`); `AGENTS.md` has a block on top naming this repository;
  `tools/lanzarote.mjs` names the fork in its `User-Agent`; the package and
  crate descriptions name the fork. The Docker build and the CI use the
  committed `Cargo.lock` (`--locked`). `make up` labels a build with
  uncommitted changes `dev`, so its source link opens the branch.
- **Texts**: two English and German texts of the fork lost their "!".
- **Server, protection** (`http.rs`, `guard.rs`, `headers.rs`, `config.rs`,
  `app.rs`): a game connection's frames are capped like its messages and
  read in small chunks; the limit per address counts an IPv6 address by its
  /64 network; new setting `OPENRADLR_MAX_CONNECTIONS` caps the open game
  connections in all; a missing platform client-address header is logged
  once; an `https://` public URL adds `Strict-Transport-Security`.
- **Server, Strava** (`auth.rs`, `strava.rs`, `strava_api.rs`,
  `session_store.rs`, `config.rs`, `http.rs`): "Disconnect" withdraws the
  server's access on Strava and forgets the athlete on every device; new
  setting `OPENRADLR_STRAVA_WEBHOOK_TOKEN` and route
  `/auth/strava/webhook/<token>` for Strava's webhook; no Strava name is kept
  and the log no longer writes the athlete number; uploads carry the sport
  type and an id from the ride's start, and the activity is no longer changed
  afterwards; Strava's refusals are told apart from no answer; only the
  game's own pages may upload or disconnect; `OPENRADLR_STRAVA_LIMITED`
  takes `owner`; the description links gocarmo.com/ride/.
- **Server, build label** (`lib.rs`): Render's `RENDER_GIT_COMMIT` names the
  running commit when the image was built without one.
- **Deploy files**: Render deploys a commit once its checks pass and gets the
  Strava keys from the Dashboard only; the new settings reach Docker Compose.
  The Docker image keeps a gzip copy of each of the client's text files,
  which the server sends instead of compressing on every visit
  (`precompressed_gzip` in `http.rs`); `deploy/check-image.sh` checks the
  copies. The Fly deploy runs as the last job of `ride-ci.yml`, after every
  check, with its token in a GitHub Environment and only in the steps that
  call flyctl, a fixed flyctl version and the Strava key made by the
  workflow.
- **Client, Strava** (`js/net/strava.js`, `js/net/stravaUpload.js`,
  `js/view/stravaUploadView.js`, `js/ride/finishPlan.js`,
  `js/view/startMenu.js`, `main.js`, `index.html`): no offer to connect for a
  ride on paddles or the simulator, or while only the application's owner
  can connect (`strava.owner_only`); what connecting keeps is said next to
  every connect button; "Disconnect" says in writing what was deleted; the
  name and link an activity gets are said before sending; a ride Strava
  already has counts as sent; a busy or refusing Strava is said plainly;
  links to Strava read "View on Strava" in every language; no Strava name is
  shown; phone riders are told the Strava app cannot upload files; the finish
  text no longer promises the elevation on a hand-uploaded file.
- **Privacy text**: names the host (Render, Frankfurt), the legal bases, the
  rights and the Portuguese data protection authority, and what Strava may
  collect about the use of its API.
- **Rider's language** (`js/net/serverErrors.js`, `js/studio/cueText.js`,
  `js/view/events.js`, `js/i18n/i18n.js`): the server's refusals, the studio
  and its classes, and the names of event rides are said in the rider's
  language; a page that frames the game can give its language with `?lang=`.
- **Source link** (`js/view/about.js`): when the client's build does not know
  its commit, the server's (`/api/info`) is used.
- **Look** (`styles.css`, `js/view/workoutView.js`, `js/view/workoutCards.js`,
  `js/view/rideMapView.js`, `js/view3d/studioScene.js`): inside a frame the
  start panel does not scroll on its own; a fade above the docked Ride bar;
  Close pinned to the foot of the About and Privacy dialogs; the power zones,
  the start screen's profile, the workout cards and the studio's low neon in
  the site's grey-to-gold; bots without a kit in neutral grey; names on the
  2D map with a dark edge; the next paddle marked in gold; tabular figures
  only on numbers; keyboard hints hidden on touch screens; the Strava offer
  as one block; several Portuguese texts reworded.

### 12.11.2026 — map data credit in ride files and on Strava, copyright line, a correction

- **Credit in what leaves the game** (`js/ride/rideRecorder.js`, `main.js`,
  `js/net/strava.js`, `js/view/stravaUploadView.js`, `js/i18n/`; server
  `strava_api.rs`, `auth.rs`): a ride on Lanzarote Lava 180 carries the
  OpenStreetMap and Copernicus notice (ODbL 1.0, section 4.3; the Copernicus
  DEM licence) in the downloaded `.tcx` file (`<Notes>`, on a line under the
  name) and `.gpx` file (`<desc>` of the file and of the track), and in the
  description of the activity the game sends to Strava, after a blank line.
  The client sends the route's id; the server takes the notice from its own
  fixed list, in the same words as the client's `ROUTE_DATA_CREDIT` (a test
  compares them), and adds nothing for any other route. The note before
  sending says so. The `.fit` file has no standard field for such a text and
  gets none: a `.fit` file uploaded by hand relies on the credit in the game
  and on the ride image. The files of the other routes are unchanged.
- **Copyright of the changes**: "© 2026 Gonçalo Carmo" in the table at the
  top, in the README and in the About dialog (`about.modified`).
- **Correction**: `client/public/strava/README.md` and
  `docs/gocarmo-strava.md` said that the "View on Strava" link is translated.
  It is not: the game shows it in English in all three languages, on purpose,
  because Strava's Brand Guidelines give that wording.

### 16.11.2026 — automatic send to Strava, ERG and MRC workout files

- **Always send to Strava at the end** (`js/view/stravaUploadView.js`,
  `js/ride/finishPlan.js`, `js/profile/profileStore.js`, `main.js`,
  `index.html`, `styles.css`, `js/i18n/`): a setting next to the Strava
  account on the start screen and in the finish dialog, kept with the rider's
  profile in the browser, on unless the rider switches it off. With it on, a
  connected rider's finished ride that the game would send from the finish
  dialog (a real trainer; never the simulated trainer or phone paddles) is
  sent after a visible 10-second countdown with a Cancel button, through the
  same upload as the "Send to Strava" button (same name, description,
  external id, checks and errors). Cancel leaves the button. A ride already
  sent, refused or whose upload may already be on Strava is never sent by
  itself. Riders who cannot connect see no change. The image still goes to
  Strava by hand only.
- **ERG and MRC workout files** (`js/ride/workout.js`, `main.js`,
  `index.html`, `js/i18n/`): the workout import also reads the plain-text
  `.erg` (minutes and watts) and `.mrc` (minutes and % of FTP) files that
  planners such as TrainingPeaks export, as steady blocks and ramps of the
  same workout model as a `.zwo` file; watts are taken against the file's own
  FTP when it gives one, else the rider's. Malformed files are refused with a
  message. The button reads "Import workout", with a line on how to bring a
  workout from TrainingPeaks.

### 16.11.2026 — "How it works" in the game, a QR code on the ride image

- **"How it works"** ("Como funciona", "So funktioniert's";
  `js/view/howItWorks.js`, `main.js`, `index.html`, `styles.css`,
  `js/i18n/`): the site now sends people straight to the game, so the game
  explains itself. A dialog in five short steps (what you need, connecting
  the trainer, picking a route, class or workout and importing `.zwo`,
  `.erg` or `.mrc` files, the end of the ride with the image, the files and
  the Strava countdown, and what the server receives, with a link to
  Privacy). It opens by itself on a browser's first visit (remembered in
  the game's settings in `localStorage`, key `openride.howItWorksSeen`) and
  from a "?" button in the start screen's header and a link in its foot.
  It ends with "Full screen and start", which asks for full screen from that
  click only, where the page may have it (else it reads "Start"), and closes
  whatever the browser answers; and "Close". A native modal dialog: Escape
  closes it, the focus stays inside.
- **QR code on the ride image** (`js/view/rideQr.js`, `js/view/rideCard.js`,
  `js/view/rideCardModel.js`): both sizes of the image carry, in the bottom
  right corner, a QR code to `https://ride.gocarmo.com/` (dark modules on a
  light square, 6 px a module upright, 8 px wide, so a phone camera reads it
  off another phone showing the image in a feed), and the footer line now
  reads "by GOCARMO Ride · ride.gocarmo.com" (it read "gocarmo.com/ride").
  Upright, the zones and the footer (with the map data credit of Lanzarote,
  same size) stand left of the code; wide, the chart stands left of it. The
  code is made in the browser by the vendored encoder below; nothing is
  fetched.

### 29.11.2026 — even motion between states, a route map on the ride screen

- **Riders placed by the server's clock** (`js/ride/smoothing.js`,
  `js/net/connection.js`, `main.js`): between two states the client moves
  every rider on with its speed. Upstream timed that from when a state
  arrived, so a state that came 20 to 150 ms late (Wi-Fi, a busy free-plan
  server) or early set the rider back or forward by speed × delay, and the
  chase camera, fixed to my rider, made the whole picture jerk; at 2 states
  a second a late state also ran past the 0.6 s the client moved riders on,
  and they stopped. Now a state is timed by its `tick`, mapped to local time
  by the earliest arrivals (`ServerClock`, which follows a changed delay at
  1 to 3 % of the speed, without jumps); riders are moved on for up to two
  state intervals and a quarter of a second; the speed between two states
  changes as it did between the last two (the speed shown in the HUD too,
  which moved in steps at 2 Hz); and a rider is moved by its shown speed
  before the error is blended out, so it no longer trails its target by
  speed / 6. Without `tick_hz` in `welcome` the client takes 20.
- **`tick_hz` in `welcome`** (server `protocol.rs`, `session.rs`, `lib.rs`,
  `app.rs`; documented in `docs/gocarmo-server-settings.md`): the simulation's ticks per second
  (`OPENRADLR_TICK_HZ`), to turn `state.tick` into seconds. An added field;
  upstream's clients ignore it.
- **Route map on the ride screen** (`js/view/minimapView.js`, `main.js`,
  `index.html`, `styles.css`, `js/i18n/`): in the cockpit layout (free
  riding), the whole lap north up, my rider in gold, everyone else on my
  route as small dots, the start as a bar; upstream's map stays in the
  broadcast layout. On the left under the route card on large screens, at
  the top left under the action buttons on phones, clear of the power,
  speed and grade. A button on it hides and shows it, remembered in
  `localStorage` (key `gocarmo.routeMap`). Drawn 8 times a second from at
  most 400 points of the lap. On a route drawn from others' map data
  (Lanzarote Lava 180) the map shows «© OpenStreetMap» in its corner. On wider screens the ride notices move below the map while it is open.

### 29.11.2026 — a clearer look for the 3D world, a metrics panel on the ride screen

- **Sky, haze and light** (`js/view3d/renderer.js`, `js/view3d/lighting.js`; the shader hash is third-party, see «Third-party material added by this fork»):
  the sky deepens to blue faster above a bright band of haze at the horizon,
  and has a sun disc with a soft edge, a halo and a wide glow; the haze is
  warmer towards the sun, and the fog of far hills is that same haze, so they
  melt into the sky behind them. The day's sky is a little deeper overhead
  and warmer at the horizon. The world is lit by the whole sky dome (zenith
  and horizon) instead of its deep blue alone, which tinted the grass grey,
  with a slightly wrapped sun and a faint sheen where the sun glints. A mild
  colour grade after the tone mapping (a little more saturation and
  contrast, a touch warmer) and a dither of half an 8-bit step against
  banding in the sky.
- **Ground detail** (`renderer.js`, `js/view3d/view3d.js`): on graphics
  "High" (the default), the ground (faces that look up: grass, fields,
  tarmac) gets lighter and darker patches from world-space noise and, within
  34 m of the camera, a fine grain; riders, crowds, water and clouds do not.
  "Low" turns it off with the shadows, as before.
- **Cost**: no draw call, pass or texture added; the extra work is in the
  fragment shaders. Measured in headless Chromium with software GL
  (SwiftShader, which runs shaders on the CPU and so exaggerates their
  cost): the same frame drawn and waited for, before and after, three runs each of two viewpoints at 1440 × 900 on "High" took 4 % longer
  in all (the start line 9 %, a hillside 1 % less; the runs themselves
  differ by up to 10 %), with the same number of draw calls (700 to 970 a
  frame). The script work of a frame, panel included, stayed at 2 to 2.5 ms.
  The extra shader work is a few dozen arithmetic operations per pixel,
  skipped where it would not show (the haze where there is no fog, the grain
  beyond 34 m, the ground detail on "Low").
- **The rider's jersey** (`view3d.js`, `jerseyTint`): lifted less
  (`[1.03, 0.93, 0.84]`, was `[1.2, 1.1, 0.9]`), because the colour grade
  made the old lift read yellow instead of the page's gold.
- **Metrics panel** (new `js/ride/rideMetrics.js` and
  `js/view/metricsPanel.js`; `main.js`, `index.html`, `styles.css`,
  `js/input/keyboard.js`, `js/i18n/`): in the free-ride and training
  layouts, a near-black panel on the right (on phones bottom right, above the
  grade) adds what the HUD did not show: the power zone on a bar from 0 to
  150 % of FTP with my power as a needle, and 3 s, weighted and average power.
  "More metrics" (key I, new action `toggleMetrics`) adds the work in kJ,
  the metres climbed, how far round the lap, the climb or sprint I am in
  with the metres left, the heart-rate zone when a maximum heart rate is
  known (the profile has none yet, so it stays hidden), and in a workout the
  block's target, my average power in the block and the time left in it.
  Open or closed is remembered in `localStorage` (key
  `gocarmo.metricsPanel`). Power now, W/kg, the zone's name, speed,
  cadence, heart rate, grade, distance and time stay where the HUD shows
  them. The figures take the ride recorder's samples (one a second) with
  running totals, so a sample costs the same however long the ride; weighted
  power is the 4th root of the mean 4th power of the 30 s rolling average,
  as in the ride summary, and a pause starts a new 30 s window. The panel is
  written at most four times a second and only what changed. Labels in
  English, German and Portuguese (`metrics.*`). The panel says "weighted
  power", as the game's summary does, not the name of another product's
  metric.
- **Tests**: new `rideMetrics.test.js` (the maths, against the summary's
  weighted power) and `metricsPanel.test.js` (the panel on a fake DOM, the I
  key, the remembered state).

### 29.11.2026 — W Lock on the ride screen

- **W Lock** (new `js/view/wattLock.js`; `js/ride/trainingControl.js`,
  `main.js`, `index.html`, `styles.css`, `js/input/keyboard.js`,
  `js/i18n/`): the manual ERG of Menu › Training, on the ride screen in the
  free-ride and training layouts. A "W Lock" button switches between the
  road (off) and ERG at the shown target (on, target in gold); − and + move
  the target by 5 W within 50 to 1000 W, and holding one repeats (after
  0.4 s, every 0.09 s). The button, the menu's Road/ERG buttons and ↑/↓
  all change the same `TrainingControl` state, so they always agree; the
  new `stepErgTarget` (also used by `adjust`) lets − and + set the target
  before locking. New key K (action `toggleWattLock`; L stays the layout),
  listed under the menu's keys when the lock can be used. Hidden while a
  workout or the FTP ramp drives the target, in the studio and with phone
  paddles; disabled, with the menu's reason, when the trainer can't hold a
  target power. The simulated trainer holds the target, so the lock works
  with it. Placed bottom right on large screens (above the band in the
  training layout, above the gear tile when shown) and as a column on the
  left edge on upright phones, the mirror of the simulator's power stepper.
  Labels in English, German and Portuguese (`ride.wLock*`,
  `drawer.wLockHint`; "W Lock" is the label in all three).
- **Tests**: new `wattLock.test.js` (the control on a fake DOM: the mode
  the menu shows, the limits, holding, the K key, hidden in workouts and
  the ramp, disabled without control).

### 30.11.2026 — physical tilt for smart bikes that lean

- **Physical tilt** (new `js/ble/incline.js`, `js/view/tiltPanel.js`;
  `js/ble/devices.js`, `main.js`, `index.html`, `styles.css`,
  `js/profile/profileStore.js`, `js/i18n/`): a smart bike that can lean
  (it offers an incline control point on a vendor service,
  `a026ee0b-…`/`a026e037-…`) follows the road's gradient, read 3 s of
  riding ahead from the route profile. The real gradient, not the Climb
  feel (which still sets only the resistance). Off until the rider turns
  it on (a one-time safety prompt), then remembered; shown only when the
  connected trainer has the service and does not say it cannot tilt.
  Safety: clamped to the device's range (about −10 % to +19 %, or what it
  reports) and the rider's maximum (5, 10, 15 or 20 %, default 10, also
  for descents); moved at most 1 % a second; written at most once a second
  and only on a change of 0.5 % or more; back to level when the ride
  pauses or ends, when the page is hidden, when the setting is turned off,
  before the trainer is disconnected and (best effort) when the page is
  left. Tilting goes on in ERG and W Lock: resistance is controlled
  separately. A big "Level" button levels the bike at once and turns the
  setting off. "Test tilt" on the start screen moves the bike to 0 %,
  +3 % and back to 0 %, each step after the rider agrees, and shows every
  write and answer (also in the device report). The protocol (op code
  0x66 and a signed 16-bit gradient in 1/100 %, answers 0xFE and events
  0xFD) is taken as facts from public open-source driver code and a
  published sniffed trace; no code was copied. The browser only opens the
  service when the trainer is picked in its chooser, so the start screen
  says so when a remembered trainer reconnected without it.
- **Tests**: new `incline.test.js` (encoding, parsing, clamping, the ramp,
  the write rate, levelling on pause, end, hide and off, the trainer's
  write queue on a fake device, the test's steps, the panel);
  `trainer.test.js` and `reconnect.test.js` expect the incline service
  among the services asked for.

### 30.11.2026 — ride files on a real map

- **Where ride files land** (new `js/route/realMap.js`;
  `js/ride/rideRecorder.js`, `main.js`, its module preload in `index.html`;
  new `docs/gocarmo-maps.md`): the `.fit`, `.tcx` and `.gpx` files and the
  FIT file sent to Strava no longer put a ride in the sea south of
  Mallorca. Lanzarote Lava 180 goes back to the real roads it was made
  from: the route's metres are turned back into latitude and longitude
  around the first trackpoint of
  `routes/sources/lanzarote-lava-180.gpx`, the inverse of how the route was
  built (within 2.1 m of the source track, under 0.6 m for 99 % of a lap).
  Every invented route (the valley routes and the velodrome) lands in open
  countryside of the Alentejo south and east of Évora, 38.3–38.6° N,
  8.0–7.5° W, each at its own spot (the larger ones at least 15 km apart),
  with its shape and size kept; a route without a spot starts at
  38.40° N, 7.84° W. Only the files change: `toFit`, `toTcx` and `toGpx` take
  the ride's `routeId` and write moved copies of the samples, and `main.js`
  passes it for every download and for Strava. The game keeps upstream's
  positions (`js/route/geo.js` and every route's `geo` unchanged), so the
  autosave, the ride image's track, splits and the ghost lap read the same
  data as before; rides uploaded before this change stay where they were.
  Rides stay virtual rides (Strava `VirtualRide`, FIT sub-sport, GPX
  `<type>`), and the OpenStreetMap and Copernicus notice of Lanzarote Lava
  180 is still in its GPX, its TCX and its Strava description. The spots
  were chosen with water and place data that is not in the repository.
- **Tests**: new `realMap.test.js` (Lanzarote against its source GPX, every
  invented route inside the Alentejo box and apart from the others, shape
  and size kept, the same positions in FIT, GPX and TCX, the FIT for Strava,
  `main.js` passing the route, the game's own positions unchanged).

## Third-party material added by this fork

- **Fonts** in `client/public/fonts/`: Anton (© The Anton Project Authors),
  Inter (© The Inter Project Authors) and JetBrains Mono (© The JetBrains
  Mono Project Authors), each under the SIL Open Font License 1.1; the
  licence texts are next to the files (`*-OFL.txt`).
- `gc-anton-tab.woff2` ("GC Anton Tab") is a modified version of Anton made
  for this fork: it holds only the digit 1, widened to the width of the other
  digits so that live numbers do not shift. Same licence (SIL OFL 1.1,
  `anton-OFL.txt`); Anton declares no Reserved Font Name.

- **Shader hash**: the `hash12` function in `client/public/js/view3d/renderer.js`
  (used by the sky dither and the ground detail) is "Hash without Sine" by
  David Hoskins (https://www.shadertoy.com/view/4djSRW), under the MIT
  licence:

  > Copyright (c) 2014 David Hoskins.
  >
  > Permission is hereby granted, free of charge, to any person obtaining a copy
  > of this software and associated documentation files (the "Software"), to deal
  > in the Software without restriction, including without limitation the rights
  > to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  > copies of the Software, and to permit persons to whom the Software is
  > furnished to do so, subject to the following conditions:
  >
  > The above copyright notice and this permission notice shall be included in all
  > copies or substantial portions of the Software.
  >
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  > IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  > FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  > AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  > LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  > OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  > SOFTWARE.

- **QR code encoder**: `client/public/vendor/qrcode-generator/qrcode.mjs`
  is `dist/qrcode.mjs` of the npm package `qrcode-generator` 2.0.4, QR Code
  Generator for JavaScript, © 2009 Kazuhiko Arase, under the MIT licence
  (text next to it, `LICENSE`), not modified (a test checks its checksum).
  It draws the QR code on the ride image. "QR Code" is a registered
  trademark of DENSO WAVE INCORPORATED.

- **Strava's "Connect with Strava" button**:
  `client/public/strava/btn_strava_connect_with_orange.svg` is Strava's own
  artwork, not modified, taken from Strava's developer site on 12.11.2026 (the
  note next to the file gives the address and the checksum). It is **not**
  under this repository's licences: neither the AGPL nor CC BY-SA 4.0 covers
  it. The Strava name and logos belong to Strava, Inc. and are used under
  Strava's API Agreement and Brand Guidelines only. GOCARMO Ride is not
  developed, sponsored or endorsed by Strava. Whoever redistributes this
  repository without using Strava's API should remove the folder.

## Third-party material inherited from upstream

- **Map data of one route.** `routes/lanzarote-lava-180.json` (and its source
  in `routes/sources/`) was made by upstream from OpenStreetMap and Copernicus
  data (`docs/routes.md`). Lanzarote Lava 180: Road geometry © OpenStreetMap
  contributors, ODbL. Elevation produced using Copernicus WorldDEM-30 © DLR
  e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under
  COPERNICUS by the European Union and ESA; all rights reserved. The same
  credit shows in the game's About dialog (`about.data`), and on the ride
  image and the ride photos of that route (`ROUTE_DATA_CREDIT` in
  `client/public/js/view/rideCardModel.js`), in its `.tcx` and `.gpx` files
  and in the description of its activities sent to Strava, all of which leave
  the game (the `.fit` file has no field for it). The road
  geometry in these files stays under the Open Database License 1.0
  (<https://opendatacommons.org/licenses/odbl/1-0/>), not under the AGPL; the
  elevation under the Copernicus DEM licence.
- **Rust libraries.** The server is built from the libraries listed in
  `server/Cargo.lock`, each under its own permissive licence, as in the
  original. The server runs on GOCARMO's host and the Docker image is built
  there from this source; it is not published. Whoever publishes the image or
  the binary has to add the licence texts of those libraries to it.

## The GOCARMO name and symbol

"GOCARMO", "GOCARMO Ride" and the sun-and-moon symbol identify this fork and
gocarmo.com, the way "OpenRadlr" and the lemon identify the original.

- **The image files** in `client/public/brand/` (the symbol, the GOCARMO Ride
  lockups and the app icons made from them) were made for this fork from
  GOCARMO's own logo. They are not upstream artwork, and "Artwork © The
  OpenRadlr contributors" does not apply to them. They are **© Gonçalo
  Carmo**, licensed under the Creative Commons Attribution-ShareAlike 4.0
  International licence (CC BY-SA 4.0),
  <https://creativecommons.org/licenses/by-sa/4.0/>. Credit them as "GOCARMO
  artwork © Gonçalo Carmo, CC BY-SA 4.0".
- **The symbol drawn in code** (`client/public/index.html`,
  `client/public/js/brand.js`, `client/public/js/view3d/gocarmoMark.js`) is
  under the GNU AGPL, version 3 or later, like the rest of the code.
- **The name and the use as a brand are reserved.** These licences cover the
  copyright in the files and in the code, not the name or the symbol as a
  brand (AGPL section 7(e) for the code; CC BY-SA 4.0 section 2(b)(2) for the
  image files); this is the model the original uses for its lemon. They give
  no right to use "GOCARMO", "GOCARMO Ride" or the symbol as the name, logo
  or app icon of another product or service. A fork of this fork picks its
  own name and icon.

`ASSETS-LICENSE.md` is the original project's text, kept unchanged. It
describes the original's artwork, not GOCARMO's. Of the folders it lists:

| Folder in `ASSETS-LICENSE.md` | In this fork |
| --- | --- |
| `docs/assets/` | kept, unchanged: the original's emblem and two screenshots |
| `client/public/icons/` | does not exist; none of its files is shipped. GOCARMO's own files are in `client/public/brand/` |
| `landing/public/`, `landing/src/assets/` | removed with `landing/` |

## Kept from the original, unchanged

- `README-upstream.md` (the original's README) and `docs/` (its
  documentation, see `docs/README.md`) still describe OpenRadlr and carry its
  name and artwork, unchanged, under their licences. They are kept as
  reference. Some of their links point at `landing/` and `app/`, which this
  fork removed.
- `LICENSE`, `ASSETS-LICENSE.md`, `TRADEMARKS.md`, `CONTRIBUTING.md`,
  `CODE_OF_CONDUCT.md`, `SECURITY.md` and `CHANGELOG.md` are the original's
  files, unchanged. `AGENTS.md` is the original's too, with a short block on
  top that says which repository this checkout is. Where they say "this
  repository" or name maintainers, they mean the original project. Problems
  with GOCARMO Ride, security reports included, go to GOCARMO
  (allez@gocarmo.com), not to the original project.
- Strava, Wahoo, Garmin and the other product names the game mentions belong
  to their owners and only say what the game works with; GOCARMO Ride is not
  affiliated with, sponsored or endorsed by any of them.
- The bots are the original's cast, unchanged, including the rare "Goldie
  Lemon" of team "Zitrone" (a nod to the original's mascot; it is a name, not
  its logo).
- Internal names are the original's: the settings start with `OPENRADLR_`,
  the server binary is `openradlr-server`, and the Docker Compose project,
  the image, the volumes and the cookies keep their names.
