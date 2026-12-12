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

**What is never uploaded:** your GitHub repositories, any code outside the Academy, or anything
from other sites.

**Who can read it**
- Only your signed-in account, enforced by the database's row-level security.
- The site's operator, as administrator of the database, could technically read it.
- The hosting provider (Supabase), which runs the database, could also technically read it.
- The connection is encrypted (HTTPS). Your progress is **not end-to-end encrypted**: do not put
  secrets or personal information in notes.

**What is not done with it.** Your data is not sold, shared, used for advertising, or sent to any
AI service.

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
- Deleting the account deletes its progress, backups and operation records.

## The site itself

A GitHub Pages site is public: anyone with the address can open it. Signing in protects your
synced progress, not the site.
