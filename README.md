# Star chart

Pick something you want to do and a reward for doing it. Every time you do it, you add a star. The stars join up into a constellation, and the sky turns from midnight to sunrise as you get closer.

Plain HTML, CSS and JavaScript: no build step, no accounts. Charts are saved in the browser you use.

- `index.html` is the homepage, `chart.html` is the app, and the other pages are ideas, progress, help and privacy.
- `logic.js` holds the rules (streaks, pace, saving), `sky.js` draws the stars and sky, `app.js` runs the app, and `site.js` runs the other pages.

Accounts and shared charts use Firebase and stay hidden until `config.js` has a project in it: see [SETUP.md](SETUP.md). `cloud.js` is built from `cloud/cloud.js` with `npm install && npm run build`. `firestore.rules` decides who can read and change what.

Run the logic tests with `npm test`.
