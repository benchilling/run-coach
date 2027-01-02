# Run coach

A free running coach for the phone, for 5K, 10K, 10 miles, half marathon and marathon. It plans each day from finished runs, a goal pace and the days someone can run. Long runs land on Saturday, for run club, unless a runner picks another day. There is no account to make and no subscription. Nothing goes online unless a runner joins the leaderboard or turns on the online backup.

- **Training data stays on each person's phone**, unless they turn on the online backup: an email and a password, in the owner's Firebase project, so it comes back on any phone. The owner of that project could open it. Nothing in this repository contains anyone's runs.
- **Watch data** (COROS, Garmin and others, or Apple Watch through the free Intervals.icu Companion app) comes through [intervals.icu](https://intervals.icu), using a key each person makes for themselves. The key is stored only on their phone.
- **Strava** has no free direct link. Runs go there from the watch's own app or as a GPX file, and come back as a GPX file.
- **Guided runs** play one sound file per session, made on the phone from the lines in `voice/`. The voice is made by a computer with [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) (OpenRAIL-M), recorded once with `tools/voice/`.
- **Street images** behind a route come from OpenStreetMap, only after someone asks for them.
- **Weather** comes from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use). It starts with San Jose. A runner's own area is used only after a tap, rounded to one decimal of a degree. It never changes the plan, and it can be turned off.
- **Every workout is a landscape.** Its hard parts are the hills, and a quail runs through it. `world.js` draws them all.
- **Every workout is a stage** on the road to race day. Cousins can share a leaderboard, by choice: a name, a small photo, stages done, stages in the plan and the share of the plan run lately go to a Firebase database (free Spark plan), and nothing else. A crew is a 12 character code. `tools/crew/firestore.rules` holds the rules that database must have.
- **The forecast** (`forecast.js`) shows the pace the next runs will probably have, the race range as of today, and how earlier forecasts did. It is worked out on the phone and never changes the plan.
- **It is not medical advice.**

## Put it online once

1. In this repository open **Settings, Pages** and set **Source** to **GitHub Actions**.
2. Open **Actions, Test and publish, Run workflow**, or push any change.
3. The address appears on the Pages screen, usually `https://YOUR-NAME.github.io/run-coach/`.

## Install it on a phone

- **iPhone:** open the address in Safari and follow the arrow: Share, then Add to Home Screen. Open it from the new icon before entering anything.
- **Android:** open the address in Chrome and choose Install app.

## Work on it

Plain HTML, CSS and JavaScript with no build tools or packages.

```
node tools/build.js          # after every change
node tests/engine-test.js    # training rules, over whole simulated seasons
node tests/dates-test.js     # start dates, chosen days, time off
node tests/coach-test.js     # no jumps in difficulty, for every kind of runner
node tests/adapt-test.js     # paces and weeks follow the runner's own results, both ways
node tests/finish-test.js    # missed long runs, early warning, skipped tests, strength
node tests/runners-test.js   # made-up runners of every kind: paces follow the body, and behind or ahead tells the truth
node tests/distance-test.js  # whole seasons for 5K, 10K, 10 miles, half and marathon
node tests/forecast-test.js  # every run hidden and forecast from the ones before it: how often the range was right
node tests/sync-test.js      # what is read from and sent to intervals.icu
node tests/files-test.js     # run files in and out
node tests/record-test.js    # recording a run: locked screens, lost signal, crashes, a full phone
node tests/recap-test.js     # the week and month against past you: only true claims
node tests/weather-test.js    # the best hour, the tips, and what the weather service may send
node tests/crew-test.js      # stages, the leaderboard, and what may be shared
node tests/vault-test.js     # two copies of the training become one without losing a run
node tests/guide-test.js     # guided runs: every call at its second, no two lines at once
python3 tests/keep-test.py   # progress is never lost: updates over real saved data, a new phone, two phones
python3 tests/links-test.py  # runs from COROS, Apple Watch and Fitbit Air, against a pretend intervals.icu
python3 tests/ui-test.py     # every screen, needs Playwright and Chrome
```

`MAINTENANCE.md` has the rules for changing it, `EVIDENCE.md` the research behind the training, and `ROADMAP.md` what comes next and what was turned down. The font is Gabarito, under the SIL Open Font License (`fonts/OFL.txt`).
