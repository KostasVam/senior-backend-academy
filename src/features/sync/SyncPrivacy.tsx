/** What cloud sync stores and who can read it, shown before sign-in (docs/SYNC_THREAT_MODEL.md). */
export function SyncPrivacy() {
  return (
    <div className="space-y-2">
      <p>
        Signing in with GitHub lets you continue on another computer. It is optional: without it, nothing leaves this
        browser.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>What is stored:</strong> your progress (answers, notes, bookmarks, sessions, design and project
          workspaces, stories and shared settings) and up to 7 earlier versions of it, on the Supabase project of
          whoever runs this copy of the site. Your theme stays on this device.
        </li>
        <li>
          <strong>What is not:</strong> your GitHub repositories, your code outside the Academy, or anything from other
          sites. The Academy asks GitHub only who you are. There is no tracking or advertising, and your progress is not
          shared with anyone or sent to any AI service.
        </li>
        <li>
          <strong>Who can read it:</strong> only your signed-in account, enforced by the database. The site’s operator,
          as administrator of the database, and the hosting provider (Supabase) could technically read it. The connection is encrypted (HTTPS), but your
          progress is <strong>not end-to-end encrypted</strong>: do not put secrets in notes.
        </li>
        <li>
          <strong>Your control:</strong> nothing is uploaded until you turn sync on. You can turn it off, sign out,
          download or restore backups, reset, delete the cloud data or delete the account at any time.
        </li>
      </ul>
    </div>
  )
}
