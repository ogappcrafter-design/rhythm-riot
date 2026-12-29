# Rhythm Riot — your Play Console steps (version 4.0, build 36)

Everything that can be done without your signing key and your Play Console login is done:
the app targets Android 16 (API 36), the release build passes in the cloud with its mapping
file, it runs on an Android 16 emulator, and the store text, screenshots, feature graphic and
privacy policy are ready. What's left needs you, in this order. Plan on about an hour.

---

## Step 1 — Merge the update on GitHub (2 minutes)

1. Open the pull request for branch `claude/play-release-api36` on
   https://github.com/ogappcrafter-design/rhythm-riot/pulls
2. Scroll down and tap **Merge pull request**, then **Confirm merge**.
3. **Success looks like:** a purple "Merged" badge. Within about 5 minutes GitHub rebuilds your
   web site, and https://ogappcrafter-design.github.io/rhythm-riot/privacy-policy.html opens the
   new privacy policy. Play Console needs that link in Step 4.

## Step 2 — Bring the leaderboards back online (2 minutes)

Your Supabase project `rhythm-riot` is **paused** (Supabase pauses free projects after a week
with no traffic). While it's paused, the game works but the leaderboards show as offline.

1. Go to https://supabase.com/dashboard and sign in.
2. Open the project **rhythm-riot**.
3. Tap **Restore project** and wait until it says it's healthy (a few minutes).
4. **Success looks like:** the project's home page shows no "Paused" banner.

Once real players are scoring every day it stays awake by itself.

## Step 3 — Build the signed release bundle on your computer (20 minutes)

You need **the same upload key you used for your September internal-test uploads** of Rhythm
Riot (a `.jks` or `.keystore` file plus its passwords). Play only accepts bundles signed with it.

### 3a. Update Android Studio and its Android 16 SDK

1. Open **Android Studio**. Menu **Help → Check for Updates** (on a Mac: **Android Studio →
   Check for Updates**) and install any update.
2. Menu **Tools → SDK Manager**. On the **SDK Platforms** tab, tick **Android 16.0 ("Baklava")
   API Level 36**. On the **SDK Tools** tab, make sure **Android SDK Build-Tools** is ticked.
   Tap **Apply**, then **OK**.

### 3b. Get the latest code

In a terminal (PowerShell on Windows, or a Codespace) run these one at a time:

```
git clone https://github.com/ogappcrafter-design/rhythm-riot.git
cd rhythm-riot
git checkout claude/new-session-0h125a
git pull
npm ci
npm run build
npx cap sync android
```

If you already have the folder, skip the `git clone` line and start with `cd rhythm-riot`.

- `npm ci` installs the exact libraries the game uses.
- `npm run build` builds the game and checks it for type errors.
- `npx cap sync android` copies the built game into the Android project.
- **Success looks like:** the last command ends with `Sync finished`.

### 3c. Open it in Android Studio

1. In Android Studio: **File → Open**, pick the `rhythm-riot/android` folder, tap **OK**.
2. Wait for the bar at the bottom to finish ("Gradle sync"). The first time it downloads
   Gradle 8.14.3, which takes a few minutes.
3. If a pop-up offers to **upgrade the Android Gradle Plugin**, tap **Don't ask for this
   project**. The project is already on a version that supports Android 16.
4. **Success looks like:** no red errors in the **Build** panel.

### 3d. Make the signed bundle

1. Menu **Build → Generate Signed App Bundle or APK…**
2. Pick **Android App Bundle**, tap **Next**.
3. **Key store path:** tap **Choose existing…** and pick your upload key file.
   Type the **Key store password**, pick the **Key alias**, type the **Key password**.
   Tap **Next**.
4. Pick the **release** build variant and tap **Create**.
5. **Success looks like:** a pop-up "Generated Signed Bundle" with a **locate** link. Your file
   is `android/app/release/app-release.aab`.
6. The deobfuscation (mapping) file is at
   `android/app/build/outputs/mapping/release/mapping.txt`. Keep a copy with this release.

**Can't find your upload key?** Don't make a new app. In Play Console go to **Test and release →
App integrity → App signing**, tap **Request upload key reset**, and follow Google's steps.
It takes Google about 2 days, then you sign with the new key.

## Step 4 — Fill in Play Console (30 minutes)

Open https://play.google.com/console and tap **Rhythm Riot**.

### 4a. Store listing

**Grow users → Store presence → Main store listing.** Copy the app name, short description and
full description from `docs/STORE_LISTING.md`. Upload from `assets/store/play/`:

- **App icon:** `play-icon-512.png`
- **Feature graphic:** `feature-graphic-1024x500.png`
- **Phone screenshots:** `screenshot-1-menu.png` through `screenshot-6-profile.png`, in order

Tap **Save**.

### 4b. Privacy policy

**Policy → App content → Privacy policy.** Paste
`https://ogappcrafter-design.github.io/rhythm-riot/privacy-policy.html` and tap **Save**.
The game also links to it from **Settings → Privacy Policy**, which Play requires.

### 4c. Data safety

**Policy → App content → Data safety → Start** (or **Manage**). The game now sends leaderboard
entries, so the answers change from "no data":

1. **Does your app collect or share any of the required user data types?** Yes.
2. **Is all of the user data collected by your app encrypted in transit?** Yes.
3. **Which of the following methods of account creation does your app support?** None, my app
   doesn't support account creation (or "My app does not allow users to create an account").
4. **Can users request that their data is deleted?** Yes (by email, as the privacy policy says).
5. **Data types:** tick these three, and leave everything else unticked:
   - **Personal info → Name** (the player name)
   - **App activity → App interactions** (scores, grades and combos)
   - **Device or other IDs** (the random player ID)
6. For **each** of the three: **Collected** yes, **Shared** no, **Processed ephemerally** no,
   **Required** (users can't turn it off), purpose **App functionality** only.
7. **Success looks like:** the preview says data is collected, none is shared, and it's
   encrypted in transit.

### 4d. Content rating

**Policy → App content → Content rating → Start new questionnaire.** Category **Game**.
Answer honestly; these are the answers that match the game:

- Violence, fear, sexuality, gambling, drugs: **No**
- Profanity or crude humor: **Yes**. "I Don't Care Tonight" has explicit lyrics.
- Users can interact or share content: **Yes**. Player names and scores show on public leaderboards.
- Shares the user's location: **No**. Digital purchases: **No**.

### 4e. Target audience and ads

- **Target audience:** pick **13–15, 16–17 and 18+**. Don't pick any age under 13, because
  player names are public. When asked whether the app could appeal to children, answer **No**.
- **Ads:** **No, my app does not contain ads.**

## Step 5 — Upload the release (10 minutes)

1. **Test and release → Testing → Internal testing** (or **Closed testing** if you're past
   internal). Tap **Create new release**.
2. Under **App bundles**, tap **Upload** and pick `app-release.aab` from Step 3d.
3. **Success looks like:** version **36 (4.0)** appears with no red errors. A yellow warning
   about large screens is normal.
4. Release name: `4.0`. Release notes (paste between the tags):

```
<en-US>
• Updated for Android 16
• Fixed the score and GROOVE meter overlapping during songs
• The main menu now fits smaller phones
• Haptic buzz on every hit now works on Android
• Tablets and foldables show the game in a centered column
• Clean player names on the leaderboards
• Polished countdown, score counter, leaderboards and tutorial
</en-US>
```

5. Tap **Next**, then **Save and publish** (or **Start rollout**).
6. **Mapping file:** Play reads it from inside the bundle by itself. To double-check, open
   **Test and release → App bundle explorer**, pick version **36**, open the **Downloads** tab
   and look for "Deobfuscation file". If it's missing, tap **Upload** next to it and pick
   `mapping.txt` from Step 3d.

## Step 6 — Getting to Production

If your developer account is a **personal account created after November 2023**, Google needs a
**closed test with at least 12 testers who stay opted in for 14 days in a row** before the
**Apply for production** button unlocks (**Test and release → Production**). Your tester swap
groups count. When it unlocks, answer Google's short questionnaire about the test and wait for
approval (usually a few days), then promote this release to Production.

---

### What I changed in this version

- Targets Android 16 (API 36), as Play requires for every new upload since Aug 31, 2026.
- Edge to edge: the game no longer slides under the status bar or gesture bar on Android 15+.
- Tablets, foldables and Chromebooks show a centered phone-shaped column.
- The score digits and accuracy no longer cover the GROOVE meter.
- The main menu fits phones with shorter screens instead of cutting off the logo.
- The Haptics setting now actually vibrates on Android.
- Player names with slurs or profanity are refused and never shown on the leaderboards.
- Privacy policy rewritten to match what the leaderboards store, and linked in Settings.
- Premium polish (gameplay, scoring and charts untouched): the countdown plays on the song's own lit
  stage instead of a black screen, the score is an arcade-style fixed-width flip counter, the
  leaderboards have a loading shimmer, designed offline and empty cards and gold, silver and bronze
  medals, the How to Play captions sit on glass panels, and the results stamp no longer covers the
  song name.
- New store screenshots and feature graphic in `assets/store/play/`.
