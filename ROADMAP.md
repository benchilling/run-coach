# Run coach roadmap

Written December 30, 2026. This file decides what gets built and what does not. `MAINTENANCE.md` still has the last word on training safety and saved data.

## Where it stands

| Item | State |
|---|---|
| 1. A plan that fits your dates | In 3.1. Long runs default to Saturday, the group's run club day. Older plans are asked once |
| 2. Connections screen | In 3.1. Nobody has tried it with a real Apple Watch or Fitbit Air yet |
| 3. Run files, Strava both ways, route | In 3.1. Also added: streets behind a route after a tap, and routes for runs that come from a watch |
| 4. First-week fixes | In 3.1. The goal fills in 9:00 only once the longest run is 3 miles or more |
| 5. Record a run with the phone | In 3.2 as a trial, and labelled that way in the app. It still needs outdoor checks on a real iPhone: a two mile run next to a watch, one with a locked screen, and one with music and spoken steps. Drop the trial note only after those |
| 6. Recaps, guided runs, calendar file | In 3.3. Guided runs are new and unproven: nobody has yet run with one on a locked iPhone |

### Known and left for later

- Shoe distance, practice for eating on long runs, and a pace plan for race day with splits. Useful, not started.
- Someone who moves from COROS to Apple Watch on the same intervals.icu account gets the last nights saved again as Apple nights, so the normal range starts from the wrong watch. Skipping nights that are identical would fix it, but would also slow down anyone who only corrects a wrong choice.
- A run recorded in another time zone and later imported from a file at home can show up twice. Comparing start times in UTC would solve it.
- `Move to` can offer a day the runner has not ticked as free.
- Not used, because they loosen a limit: steps of half a kilometer for very short runs, and restarting above 4 km after a month off.

The rest of this file is the plan as written.

## 1. The product

Run coach is a free half marathon coach on the phone that decides each day's run from what you really ran, how you feel and how much time is left. It never charges, never needs an account of its own, and says plainly what it does not know.

**Who it is for:** a small family group, about 2 to 8 people, training for a half marathon in autumn 2027. Some have a GPS watch, some have an Apple Watch, some have only a phone. Some want 9:00 a mile, and some have never run.

**Five principles for saying no**

1. **If it can lose a run or mislead someone about one, it does not ship.** A missing feature costs less than a wrong number.
2. **If anyone has to pay, it is not a feature.** That includes the owner paying so that others do not.
3. **If it needs a server, a secret or an account of ours, the answer is no** until the owner decides otherwise.
4. **If it makes training harder, or rests on comparing people, it needs evidence first.** Safety rules never loosen for convenience.
5. **If it needs looking after every month, it must save someone a tap every week.** Four tabs stay four tabs.

## 2. Release 3.1, tonight

Two requests from the owner are must-haves: a plan that flexes around when people start and check in (item 1), and connections to Strava and the other important apps (items 2 and 3).

| Order | Item | Size | Ships tonight? |
|---|---|---|---|
| 1 | A plan that fits your dates | L | Must |
| 2 | Connections screen | M | Must |
| 3 | Run files, Strava both ways, route and splits | M | Must |
| 4 | First-week fixes | S | Must |
| 5 | Record a run with the phone | L | Only if every check passes |
| 6 | Tests, notes and release | S | Must |

**The cut line is after item 4.** The app must work after each item. If item 5 is not perfect tonight, hide its button, ship the rest, and release it on its own later.

Release 3.1 contacts no new website. Links to other sites open in the browser. The run-walk start for new runners is already done and is not planned here. Everything below must keep it working.

**Confirm these four things before building. They are from memory or untested:**

- The name of the wellness field intervals.icu uses for Apple's kind of HRV (believed to be `hrvSDNN`, separate from `hrv`). See item 2.
- What the Intervals.icu Companion listing says today: price, iOS version, and whether planned workouts and Strava export are free.
- Whether a Home Screen web app can keep the screen on. It is believed to work from iOS 18.4. See item 5.
- The current menu wording on Strava's website for exporting a run.

---

### Item 1. A plan that fits your dates

**Problem:** the plan assumes you start the day you fill in the form, can run on any day, and never go away.

What 3.0 does now, found by running its engine:

- Set up with a longest run of 5 miles, then never run. Three weeks later it offers a **5.5 mile** long run, as if the training had happened, and says nothing.
- Go 99 days or more without a run and the message about the break disappears.
- A start date in the future is ignored. Sessions begin at once.

What already works and stays: a shorter runway does reshape the phases, weekly distance and long runs, and breaks of 8 to 98 days are eased back in.

#### 1a. Start date

- On the start form, under the race date: **"When do you start?"** with `Today`, `Next Monday`, `Pick a day`. The latest choice is 14 days before the race.
- One live line below it, from the real engine: *"Starting January 4 leaves 39 weeks. The plan gets shorter from the front. The race weeks stay the same."* If time is too short for a pace goal, say so here: *"That leaves 10 weeks. Enough for a comfortable run-walk finish, not for a pace goal."*
- Before the start date, Today shows **"Your plan starts Monday"**, the first session, and `Start today instead`. Days before the start are rest days. Nothing is sent to a watch for them.
- A run logged before the start date moves the start to that day.

#### 1b. The start moves by itself

Work it out each time the plan is drawn. Do not save it.

- No run yet: the start is today or the chosen date, whichever is later.
- First run seven or more days after the chosen date: the start is the day of that run.
- Otherwise: the chosen date, so nobody who already runs sees a change.

The distances typed on the start form go stale without a run. Use 100% for 7 days, 85% up to day 14, 70% up to day 28. After 28 days treat the runner as new, through the existing new-runner start. Never fall back to a default longer than what was typed.

Today says it once: *"You have not run yet, so the plan now starts today. 36 weeks left. Nothing to make up."* With `Update my numbers`.

#### 1c. Days you can run

- Seven day buttons, on the start form and in Setup: **"Days you can run"**, all on at first. "Runs a week" stays. "Long run day" lists only chosen days.
- With all seven on, the engine must behave exactly as before.
- Otherwise, try every way of placing the week's sessions on the free days and keep the one closest to the normal layout, under these rules: hard days 48 hours apart, no hard day right before or after a long run, no four days in a row if it can be avoided. This was tried in a throwaway script and gives sensible weeks for every pattern tested.
- If no day is legal for the hard session, for example only Saturday, Sunday and Monday, it runs easy and says why: *"Your days are too close together for a hard session, so this one is easy."*
- Fewer than three days: *"This plan needs three days a week. With fewer, keep the long run and one easy run, and choose a later race."* Do not save it.

#### 1d. Time off

- On Plan, under the week: `Time off`. The sheet asks **From**, **Until** (or `I don't know yet`) and why: `Away or busy`, `Ill`, `Hurt`.
- `Ill` and `Hurt` also open the check-in, so the existing pain and fever rules stay in charge.
- Days off count as days you cannot run. If a week gets short, drop easy runs first. A long run may move up to two days earlier if it stays at least five days after the last one. If it cannot, it is skipped, never squeezed in.
- After 8 or more days off, the forecast uses the same step-back as a real break.
- Plan shows *"Time off"* on those days. Today shows *"Time off until July 12. Enjoy it."* and `I'm back`.
- Limits: 60 days each, five on file, and never over race day.

#### 1e. Welcome back

Shown when the last run is 8 or more days old and this break has not been answered yet, after any sync has finished. It counts as answered per break, so it never nags.

> **Welcome back**
> Your last run here was 17 days ago. Did you run since?
> `Yes, add it` `No` `I was ill or hurt`

After `No`, show what changed, in the plan's own numbers:

> Your first run is easy, 25 minutes, tomorrow.
> This week is about half your usual distance. It builds back over three weeks.
> Goal 9:00 a mile: needs a new test, planned for April 6.
> Nothing gets added to make up for missed runs.

After 28 days or more, the main button is `Start again from today`. It asks for the longest run and days again, keeps all history, and uses the new-runner start where it applies.

**Opening the app every day is never required.** The day's plan depends on runs and dates, not on visits. No streaks, no "you missed".

**If something fails:** unreadable days or time off are ignored and the plan falls back to all days free. New settings go into backups and are checked on the way in.

**Left out:** carrying a missed long run into the next week, different days in different weeks, two runs a week, planning around work hours.

**Upkeep:** low. It is all in the engine, which has season-long tests.

**Checks**

1. Longest run 5 miles, no runs, opened 21 days later: long run at most 3.5 miles, no hard session in the first 7 days, start is today, the message shows once.
2. Longest run 1.5 miles, no runs, opened 35 days later: new-runner start, nothing hard for three weeks.
3. Start chosen 12 days ahead: only rest days until then, first session on or after that date, nothing on the watch calendar before it.
4. Every start date from today to 14 days before the race, one week apart: a plan is built, race day is in it, no safety rule is broken.
5. All 99 sets of three or more days, with 3, 4 and 5 runs, over a whole season: no session on a day not chosen, hard days 48 hours apart, no more than the chosen number of runs.
6. All days free, no time off: the same plan as before this change for five reference runners.
7. Ten days off in the middle of a season: no sessions in it, first run back is easy, that week at about 70%.
8. A 120 day break: the welcome card shows, the first run is easy, the screen explains itself.
9. Save a backup, wipe, restore: days, start date and time off are still there.

---

### Item 2. Connections screen

**Problem:** the only connection offered is called "COROS watch", needs an "API key", and leaves an Apple Watch owner with no way in.

**Where:** a detail screen called **Connections**, opened from the button at the bottom of Today, from the first row of Setup, and from the start form. The COROS and Fitbit cards leave Setup. No fifth tab.

**Top: "What do you run with?"** `COROS` `Apple Watch` `Another watch` `Just my phone`. The answer is saved and also asked on the start form. It decides which steps show and the main button on Today. People build their plan first and connect after.

**What each connection does.** Show this as rows that open, each with "Comes in" and "Goes out":

| Connection | Comes in | Goes out | Free? |
|---|---|---|---|
| COROS | Runs, laps, heart rate, sleep, resting heart rate, HRV | Next 7 days of workouts to the watch | Yes |
| Apple Watch and Apple Health | Workouts, sleep, resting heart rate, HRV | Next 7 days of workouts to the Workout app | Yes, check the listing for paid extras |
| Garmin and other watches | Whatever the watch sends to intervals.icu | Workouts, if intervals.icu supports sending to that watch | Yes |
| Strava | Runs, by file | Runs, by the watch's own link or by file | Yes, but not direct |
| Fitbit | Last night's numbers, typed | Nothing | Yes |
| Files | GPX and TCX runs, backups | GPX runs, backups | Yes |

**Watch steps, three for everyone.** Show only the chosen watch.

1. **Make a free intervals.icu account.** *"This app has no server. intervals.icu is a free training site that passes your watch data to it."* Button opens the site.
2. **Let your watch send to it.**
   - COROS: *"In intervals.icu Settings, connect COROS. Turn on wellness data and planned workouts."*
   - Apple Watch: *"Get the free app Intervals.icu Companion (iOS 18.6 or later). Sign in with the same account and allow workouts, sleep and heart data."* Button opens the App Store. Below it: *"New here and not yet tested by anyone in our group. Tell us what breaks."*
   - Another watch: *"In intervals.icu Settings, find your watch and connect it. If it is on that list, its runs come here."*
3. **Connect this app.** *"In intervals.icu Settings, under Developer Settings, create a key and copy it."* Then one big button, `Paste and connect`, which reads the clipboard. A box for typing it stays below. Call it a **connection key**, with *"intervals.icu calls it an API key"* once in small text.

Before step 1, plainly: *"Your runs, sleep and heart data will then also be stored by intervals.icu, under its own terms."* For Apple Watch add the Companion app.

**Then prove it works.** After connecting, and always at the top of the screen, show what really arrived:

> Runs: last one yesterday
> Sleep and resting heart rate: last night
> HRV: night 6 of 11 toward your normal range

| What happened | What it says |
|---|---|
| Key refused | The message used today |
| Connected, nothing there | *"Connected, but nothing has reached intervals.icu yet."* Then one line for the chosen watch. Apple Watch: *"Open Companion with the phone unlocked, wait for it to finish, then check again."* `Check again` |
| Runs but no sleep or HRV | *"Runs arrive. Sleep and HRV do not."* and where to switch them on |
| Runs hidden because they came through Strava | *"Strava does not allow its runs to be passed on. Connect your watch to intervals.icu instead."* |
| Offline | *"You are offline. Your plan still works."* |

**HRV from Apple must be kept apart.** Apple and COROS measure HRV differently, and mixing them would trigger false recovery warnings.

- Add `apple` as a recovery source beside `coros` and `fitbit`. Nights save under it and never share a normal range with another source.
- For `apple`, read whichever of the two HRV fields has more nights and use only that one.
- Backups drop unknown sources today, so teach them `apple`.
- After "Send week to watch", name the right app: COROS app or Companion.

**Doubles:** *"Use one route per run. If COROS is connected, do not also send COROS runs through Apple Health."* The existing duplicate check stays as the net.

**Strava row, honest first line:** *"Strava charges developers for direct links, so there is none here. These free routes work in both directions."* Then the steps from item 3, and: *"This app cannot see whether Strava is linked."*

**Fitbit row:** the typed form as it is, and *"Google has no free link this app can use."*

**Android:** *"There is no free link we have tested for Health Connect. Record here, type the run, or import a file."*

**Left out:** any sign-in window, detecting the watch, a direct Strava link (see section 6), Fitbit through Apple Health until someone has tried it.

**Upkeep:** medium. Setup steps on other people's sites go out of date. Keep them to one line each, and add Companion to the watch list.

**Checks**

1. Each of the four answers shows only its own steps, at most three, and survives closing the app halfway.
2. With canned intervals.icu answers, each row of the table above gives exactly its message.
3. Nights with both HRV fields, or a change of field midway, never mix in one normal range. Switching from COROS to Apple Watch starts the range again at night 1 of 11.
4. Someone already connected updates and sees no change except the new screen. Same key, same data.
5. If clipboard reading is refused, the typing box gets the focus and nothing breaks.
6. The words "API key" appear once on the screen. The key never appears in a backup or problem report.

---

### Item 3. Run files, Strava both ways, route and splits

**Problem:** a run that lives in Strava or another app cannot get in, a run made here cannot get out, and there is no route to look at.

**In**

- Rename `Import TCX` to `Import a run file`. Accept GPX and TCX, several at once.
- A GPX file has no distance in it. Use one shared function to turn positions into a run, for imports and later for recording. Average the position over 5 seconds, then count distance only after moving 15 meters. In simulated noise that stayed within about 5%, while adding up raw points came out 40% to 400% too long. The noise was made up, so the outdoor checks in item 5 still decide.
- Accept files marked as running, or with no sport and a running pace. For a walk or ride: *"That file is not a run."*
- A run already here is updated, not added twice.

**Out**

- Any run with a route gets `Save run file` through the share sheet, or a download where sharing is refused. It makes a GPX with positions and times, and a new section after each gap.
- Under it: *"This file shows where you started. Think before you send it to someone."*

**Strava, on the Connections screen and on the run page**

- *Out, with a watch:* *"Best: switch on Strava inside your watch's own app. Every run then goes by itself."*
- *Out, by file:* `1. Save run file`, `2. Open Strava upload`. Then: *"Choose the file there."* And: *"Skip this if your watch already sends to Strava, or the run appears twice."*
- *In:* *"On the Strava website, open the run, choose Export GPX, then import it here."*

**Route and splits on the run page**

- Draw the route as a line on a plain background, slower to faster in shades of one color, with start, finish and mile marks. No street map in 3.1.
- A split table per mile or kilometer. Work it out when the page opens. **Never save mile splits as laps**, because the engine compares laps with planned reps and would mark sessions wrongly.
- Break the line at gaps and write *"3 min not recorded"* there.

**Storage:** keep the route inside the run as one flat list of whole numbers, thinned to 500 points, about 5 KB. A season then fits in the storage used now, and routes are in every backup. When space runs out, drop routes from the oldest runs, never the runs. The backup sheet gains: *"It includes your routes, so keep it private."*

**Left out:** FIT files, street map, routes for runs that came from a watch, Strava's full account archive, sending a file to Strava without the browser.

**Upkeep:** low. GPX has not changed in years.

**Checks**

1. A GPX of a known 5 km path with noise imports within 5% of 5 km. Five minutes standing still adds less than 60 meters.
2. Save a run as GPX and import it again: still one run. On an empty app: the same date, time within 5 seconds, distance within 2%.
3. Broken, empty, cycling and 20 MB files give a clear message, change nothing and do not freeze the app.
4. A threshold session imported by GPX gets no false "reps done".
5. 170 runs with routes, a full season, save and reload within the storage limit.
6. The problem report and "Copy my training" contain no positions.

---

### Item 4. First-week fixes

Small, certain, and each one was a real stumble in user testing.

1. **Time without distance.** In Log a run: *"Don't know the distance? Leave it blank."* The app fills it in at the planned pace and marks it *"estimated"* wherever it shows. An estimated run counts toward the week and the long run limit, and never sets paces. This lets someone with only a phone and a clock train from day one.
2. **Goal starts empty for new runners.** Hint: *"9:00 a mile is a strong goal if you already run every week. Blank is fine, and you can set one after your first test."* Existing goals do not change. See section 6.
3. **Feel leads when there is no heart rate.** With `Just my phone`, or no heart rate in 28 days, the headline is *"Full sentences"* and heart rate moves to small text.
4. **The colored "Next" card opens the session.**
5. **Say well done, once, in words:** first run, longest run so far, first full week. For example *"Longest run yet: 4.2 miles."* No badges.
6. **Progress shows only charts with data.** One line replaces the rest: *"Five more charts appear once you have runs with heart rate."*
7. **Backup reminder sooner** for people without a connection: after 5 runs, then monthly.
8. **One safety line on the start form:** *"If you have a heart condition, chest pain, or a doctor has told you to limit exercise, ask them before you start."* It asks for no answer and stores nothing.

**Checks**

1. A run logged with time only counts at the planned pace, shows as estimated, survives a backup, and does not move any pace.
2. A new phone-only runner with nine runs sees no empty chart and no heart rate headline.
3. "Longest run yet" shows once per record, never for the first run, and never for an estimated distance.
4. Someone with a saved goal still has it after the update.

---

### Item 5. Record a run with the phone

**Problem:** someone with only a phone cannot measure a run here. The limit is hard: **an iPhone stops giving location to a web app the moment the screen locks or another app opens.** Every choice below exists so that nobody finds that out after a run.

**Getting in:** with `Just my phone`, Today's main button is `Start run` and the second is `Log a run`. For everyone else it is a small button on the log screen. It is never the main button on a rest day, and it is not offered on a day stopped for pain or fever.

**Screen 1: "How will you carry your phone?"** Remembered, but shown every time.

- **`In my hand or on my arm`** goes to recording.
- **`In a pocket`** does not record. *"This app cannot record in a pocket. The phone stops sharing location when the screen locks. Use a free app that can, like Nike Run Club or Strava, then come back and type the distance and time."* Buttons: `Log a run`, and `Make it automatic` to Connections.
- **`On a treadmill`** gives the timer and spoken cues without GPS, then asks for the belt's distance.

**Screen 2: ready check**

- *"Keep this screen on until you finish. If it locks or you open another app, that part of the run is not recorded. Start your music first."*
- Three live lines, each true or marked as a problem: `Location: within 8 m`, `Screen: will stay on`, `Voice: on`.
- `Start` works once the position is within 25 meters. After 30 seconds without that: `Start anyway`, with *"Time counts now. Distance starts when the signal is good."*

| Problem | What it says |
|---|---|
| Location refused | *"Location is off for this app. You can still use the timer and type the distance after."* Plus where to turn it on |
| Only a rough position | *"Your phone is sharing a rough area only. Turn on Precise Location."* |
| Screen cannot be kept on | *"Your phone may lock by itself. Turn off Low Power Mode, or set Auto-Lock to Never for this run."* Location is then marked as at risk |
| Session over 75 minutes | *"Keeping the screen on this long uses a lot of battery. A watch or a pocket app is safer today."* |
| Not enough storage | *"Not enough room to record safely."* No start |

**Screen 3: running.** Black background. Time, distance, average pace, the current step and its countdown. A status line that is always true: *"Recording"*, *"No signal for 20 s"*, *"Paused"*. After 10 seconds without a touch only the numbers stay. `Pause` and `Finish` need a one second hold, so sleeves and rain cannot end a run. The pause screen adds: *"Something hurts? Stop here and walk home. A short run is fine."*

**Voice:** the start, each step (*"Walk, one minute"*), each mile or kilometer, and signal lost and found. One switch. *"May lower or pause your music."* It uses one shared list of steps from the session, so run-walk sessions work by ear.

**Gaps**

- If the page is hidden, or no position comes for 30 seconds, mark a gap. Leave its time and distance out of the totals, so the pace stays true.
- On return, ask for location again and show a full-width banner until tapped: *"3 min 12 s not recorded. The screen was off."* Say it aloud too.
- At the finish, list the gaps and offer `Leave it out` (chosen) or `Add about 0.3 miles and 3:12`, a straight line marked as an estimate.

**Never lose a run**

- Save every 5 seconds, and on every pause, gap and finish, in small pieces under their own storage names. Delete them only after the finished run has been read back.
- Time comes from the clock, not from counting ticks.
- Reopened after a crash: *"You have an unfinished run from 7:42. 1.8 miles in 19:20."* `Continue` (within 30 minutes, with a gap marked), `Save it as it is`, `Delete` (asks first).
- An app update, a sync, midnight and a second open copy must not touch a recording. The update waits.

**After:** the normal "How it went" screen, with the route and splits from item 3.

**Phone distance never sets paces.** Tests, tune-ups and races ask for the official or measured distance. Laps are saved only when the voice led the session, and they are its steps, never miles.

**Label:** *"New. If you have a watch, wear it too and compare."* It stays until a person has done the outdoor checks below.

**Left out:** recording in a pocket, heart rate, auto-pause, live map, live location for family, pace alarms, automatic upload.

**Upkeep:** the highest on this list, because each iOS release can change location, screen and voice. It is worth it because phone-only runners have nothing else here. If it causes two lost runs that cannot be fixed, remove it and keep the timer.

**Checks a tester can run on a computer**

1. A simulated 5 km with realistic noise: within 5%. Standing still for 5 minutes: under 60 meters.
2. Hidden for 3 minutes in the middle: the banner shows, both totals leave it out, both finish choices give the right numbers.
3. Close the page without warning at minute 12: everything up to the last 5 seconds comes back.
4. Location refused, rough, lost for good, and screen lock refused: each message shows, and a timed run can still be saved.
5. A new version arrives, midnight passes, a second copy opens: the recording goes on.
6. A run-walk session gives every cue in order. A session cut short is not marked as complete.
7. A short tap never pauses or ends a run.

**Checks only a person outdoors can do**

1. Two miles on an iPhone with a GPS watch on the other wrist. Distance within 5%.
2. Lock the screen on purpose for one minute. The gap must show, and be spoken, on return.
3. Music and voice together. Note what the music does.

---

### Item 6. Tests, notes and release

- Every check above that a computer can run goes into the test files. Keep all existing tests.
- `README.md`: once connected, a runner's data is also held by intervals.icu, and by Companion for Apple Watch. The app itself still has no server.
- `MAINTENANCE.md`: add the new saved names (`apple`, `phone`, time off, days, the recording pieces), "phone distance never sets paces", and Companion plus Safari location and screen changes to the watch list.
- `NEWS`, in one line: *"The plan now fits your start date, your days and your time off. Connect Apple Watch, Garmin or COROS, and move runs to and from Strava."* Add recording only if it ships.

### Day one for a phone-only runner

Open the link, add it to the Home Screen, answer the form with `Just my phone`. Today shows one session in plain words. Tap `Start run`, or run by the clock and log the time alone. Rate it with three taps. No account, no connection.

### Fewest steps for an Apple Watch

Build the plan first. Then three steps: account, Companion, paste the key. The screen then shows what arrived. No step can be removed without a server.

## 3. What comes next

### Release 3.2

| Item | Why it waits |
|---|---|
| Street map behind the route, off until tapped, and routes for watch runs | It contacts a new site and needs its own credit line, privacy note and offline behavior |
| Send phone recordings to intervals.icu, by choice | It writes to someone's account and can create doubles. Recording must prove itself first |
| Proof of progress without heart rate: pace of runs that felt easy | It needs a few weeks of real phone-only runs to design honestly |
| Suggest a goal pace after the first test | No first test happens before then |
| Do a missed long run on Monday or Tuesday | It crosses the engine's week, where the 10% and 48 hour rules are counted |
| Fitbit sleep and resting heart rate through Google Health, Apple Health and Companion | Untested. One person with a Fitbit has to try it for a week |
| Strava history from the account archive, and FIT files | It needs a real archive to build against. One run at a time works now |
| Plain words for terms like sub-threshold, and why weeks look alike | Better written after watching real people read the new Plan screen |

### Later

| Item | Why it waits |
|---|---|
| Share my week as a picture | Nice, but nobody needs it to train |
| Draw a route to measure it | It needs a map you can move, which is a lot to look after for a rare need |
| Shoe mileage | Weak demand, and many watch apps and Strava already do it |
| Android Health Connect | No free link is tested, and nobody has asked |
| Other race distances | After the first half marathon |

## 4. Not doing

| Asked or expected | Why not | Free way today |
|---|---|---|
| Recording with the phone locked in a pocket | iPhone does not allow it for web apps. It needs an App Store app and Apple's yearly fee | A free recording app, then type or import the run |
| Reading Apple Health directly | Web pages cannot | The Companion route in Connections |
| Passing Strava data through intervals.icu | Strava forbids it | Export the run as GPX |
| Live location for family | It needs a server and background location | The phone's own location sharing |
| Bluetooth heart rate straps | iPhone Safari cannot connect to them | Pair the strap with a watch |
| Notifications and Home Screen widgets | The first needs a server, the second an App Store app | A repeating phone reminder on your run days |
| Calendar file of the plan | The plan changes daily and a downloaded file would not | Workouts sent to the watch stay up to date |
| Accounts or cloud backup | It means holding other people's health data | Save the backup file to a cloud folder |
| Streaks and pace rankings | They reward running through pain and shame rest days | The owner chose a leaderboard on 2026-12-31, ranked by share of each runner's own plan, where extra runs earn nothing and pain, illness and time off cost nothing |
| Weight and calories | Little gain for a half marathon and real harm for some | None offered |

## 5. How we will know it worked

Nobody is tracked and nothing is sent. We ask, and the phone can count for itself.

**Ask everyone after two weeks:**

1. Did your first run get saved without help?
2. Did the app ever lose a run or show a wrong one?
3. Did you change your days, start or time off, and did the plan make sense after?
4. What did you stop using?

**Good looks like:**

- Everyone has a plan, and a first run saved in the first week.
- Lost runs: zero. One lost run stops all other work.
- At least one Apple Watch run arrives with no typing.
- Outdoor recordings within 5% of a watch on three runs.
- Someone who was away for a week or more came back and kept going.
- By week 8, each person can name one thing that got better.

**If someone chooses to copy a problem report,** it also gives counts only: recordings started, finished and with gaps, and runs by source in 28 days. No times, places, distances or names.

## 6. Decisions for the owner

**1. Pay for a direct Strava link? Recommendation: no.**

- *What it adds:* runs from Strava appear by themselves, and phone recordings go out by themselves.
- *What it costs:* a Strava subscription at $79.99 a year or $11.99 a month, a small free server to hold a secret, and a limit of one person at first and 10 before Strava reviews it. If the payment or server stops, it stops for everyone. Strava's rules on sharing data with AI tools would also need checking, because "Copy my training" is made for that.
- *Without it:* anyone with a watch still gets every run into both places by itself. Only phone-only runners move files by hand.
- *Say yes if* most of the group records in the Strava app and will not use a file.

**2. Should new runners start with an empty goal instead of 9:00 a mile? Recommendation: yes, and 3.1 is built that way.**

- *Why:* a person who runs two miles sees a goal the app cannot judge until the first test. After the test they can set a real one, and 3.2 will suggest it.
- *Trade-off:* the app looks less ambitious on day one. Goals already set stay as they are, and anyone can still type 9:00.

**Two favors, not decisions.** Only people can do these: a two mile run with phone and watch together before the group relies on recording, and one Apple Watch owner to try the three steps first.
