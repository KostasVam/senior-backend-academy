# Privacy

This notice describes what Senior Backend Academy does with your data. It is a plain
description of the software, not a legal document, and it makes no claim of compliance with any
law. The same summary appears in the app under **Settings → Cloud sync** before sign-in.

## Without an account (the default)

- Your progress is stored only in this browser (IndexedDB). It never leaves the device unless
  you export it.
- This covers answers, notes, bookmarks, sessions, design and project workspaces, stories and
  settings.
- The site requests files only from its own address. There is no analytics, tracking,
  advertising or third-party script.
- Code you write in the Code Lab runs in your browser and is never sent anywhere.

## With cloud sync (optional, and only where the site's owner has set it up)

**Signing in**
- You sign in with GitHub through Supabase Auth.
- The Academy asks GitHub only who you are, with no extra permissions. Supabase stores what
  GitHub reports about the account (such as its id, user name, e-mail address and avatar) to
  identify it.
- The session is kept in this browser's local storage.

**What is uploaded**
- Nothing is uploaded until you turn sync on for your profile.
- Then your progress, as listed above, is stored in the Supabase project of whoever runs this
  copy of the site. Up to 7 earlier versions are kept for up to 30 days.
- Your theme and your last-export date stay on the device.
- An adopted study plan (Part 8.3) is one of the synced settings: its title, objective, dates and
  activities, without your coach's reasoning, which is shown before adoption and not stored. A
  proposal you only check or cancel is never stored or uploaded.

**What is never uploaded:** your GitHub repositories, any code outside the Academy, or anything
from other sites.

**Who can read it**
- Only your signed-in account, enforced by the database's row-level security.
- The site's operator, as administrator of the database, could technically read it.
- The hosting provider (Supabase), which runs the database, could also technically read it.
- The connection is encrypted (HTTPS). Your progress is **not end-to-end encrypted**: do not put
  secrets or personal information in notes.

**What is not done with it.** Your data is not sold, shared or used for advertising. It is not
sent to any AI service unless you turn on sharing with your AI connector (below).

**Sharing with your AI connector (optional, off by default).** On the Coach page, with cloud sync
on, you can turn on "Share with my AI connector". Then:
- after each sync, this device stores a compact coach summary with your synced account: goal,
  plan, per-concept evidence and states, misconceptions, due reviews, recent activity and project
  stages. Your background text is included only if you also tick "Share my background text too".
- Notes, answers, stories, design and project text, incident drafts, your e-mail address, account
  ids and tokens are never in it.
- An AI client that you connect yourself, with your own sign-in and approval, can read that
  summary and your latest sync revision and its time, and only yours. It cannot change anything
  in the Academy.
- With the same approval, the client can also read your account's own record at the sign-in
  provider (Supabase Auth): your e-mail address and what GitHub reported about the account. The
  provider allows this for any connected client; the consent page says so.
- **The AI provider processes what its client reads and may keep it under its own terms.** The
  Academy cannot recall it from the provider.
- Turning sharing off on any of your devices deletes the stored summary at once and switches
  sharing off for your account, so no device shares again until you turn it on again.
- Turning cloud sync off or signing out does **not** delete the summary: it stays stored until
  you turn sharing off, delete your cloud data or delete your account.
- Revoking the connector's access is separate: on the Coach page, "AI access and privacy" lists
  the AI clients you authorized (by name and date only) and revokes one, after a confirmation
  that offers to stop sharing first; then remove the connector in your AI client too. The list
  is read only when you ask, with your own sign-in. An access token already issued keeps working
  for up to one hour; with sharing off it finds nothing to read.
- Sharing is on for your account only after you turn it on and agree on a device; each device
  shares only while its own switch is on. The time you agreed is kept on that device.
- This applies only where the site's operator has deployed the connector. On a site without it,
  the switch can store the summary but no AI client can read it.

**Your control.** In Settings you can, at any time:
- turn sync off;
- sign out, optionally removing the account's copy from this device;
- download, merge or restore a cloud backup;
- reset the cloud progress;
- delete all cloud data;
- delete the account with everything it stores.

Revoking the Academy's access in GitHub's settings (Applications) is separate and also
available.

**Retention**
- Cloud progress is kept until you reset or delete it, or until the operator deletes the
  project.
- Backups are pruned after 30 days or beyond 7 versions.
- Deleting the account deletes its progress, backups and operation records, and any shared coach
  summary.

## The site itself

A GitHub Pages site is public: anyone with the address can open it. Signing in protects your
synced progress, not the site.
