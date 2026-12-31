# Run coach

A free half marathon coach for the phone. It plans each day from finished runs, recovery and a goal pace. There is no account, no server and no subscription.

- **Training data stays on each person's phone.** Nothing in this repository contains anyone's runs.
- **COROS data** comes through [intervals.icu](https://intervals.icu), using a key each person makes for themselves. The key is stored only on their phone.
- **It is not medical advice.**

## Put it online once

1. In this repository open **Settings, Pages** and set **Source** to **GitHub Actions**.
2. Open **Actions, Test and publish, Run workflow**, or push any change.
3. The address appears on the Pages screen, usually `https://YOUR-NAME.github.io/run-coach/`.

## Install it on a phone

- **iPhone:** open the address in Safari, tap Share, then Add to Home Screen. Open it from the new icon before entering anything.
- **Android:** open the address in Chrome and choose Install app.

## Work on it

Plain HTML, CSS and JavaScript with no build tools or packages.

```
node tools/build.js          # after every change
node tests/engine-test.js    # training rules, over whole simulated seasons
node tests/sync-test.js      # what is read from and sent to intervals.icu
python3 tests/ui-test.py     # every screen, needs Playwright and Chrome
```

`MAINTENANCE.md` has the rules for changing it. Fonts are Barlow, under the SIL Open Font License (`fonts/OFL.txt`).
