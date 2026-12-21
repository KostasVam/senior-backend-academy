import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { hubFor } from '@/domain/guided/hubs'
import { cn } from '@/ui/cn'
import { Icon } from '@/ui/Icon'
import { SyncIndicator } from '@/features/sync/SyncIndicator'
import { Button, Kbd } from '@/ui/primitives'
import { useHotkeys } from '@/ui/useHotkeys'
import { startBackgroundWork } from './background'
import { CommandPalette } from './CommandPalette'
import { isFocusPage, setFocusLayout, useFocusLayout } from './focusLayout'
import { GUIDED_NAV, NAV, NAV_GROUPS, SECONDARY_NAV, type GuidedEntry, type NavEntry } from './nav'
import { closeGuidedOffer, setNavMode, useGuidedOfferClosed, useNavMode } from './navMode'
import { syncTitleWithHeading } from './pageTitle'
import { startCrossTab, updateSettings, useApp } from './store'

function NavItem({ entry, onNavigate }: { entry: NavEntry; onNavigate: () => void }) {
  return (
    <NavLink
      to={entry.to}
      end={entry.to === '/' || entry.to === '/analytics'}
      onClick={onNavigate}
      // aria-keyshortcuts cannot express a two-key sequence, so the keys go in the description.
      {...(entry.key && { title: `Shortcut: G then ${entry.key.toUpperCase()}` })}
      className={({ isActive }) =>
        cn(NAV_ITEM, isActive ? NAV_ACTIVE : NAV_IDLE)
      }
    >
      <Icon name={entry.icon} />
      <span className="truncate">{entry.label}</span>
    </NavLink>
  )
}

const NAV_ITEM = 'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium'
const NAV_ACTIVE = 'bg-accent-soft text-fg'
const NAV_IDLE = 'text-muted hover:bg-surface-2 hover:text-fg'

/** A guided hub: highlighted on its own page and on every page it contains. */
function GuidedItem({ entry, current, onNavigate }: { entry: GuidedEntry; current: boolean; onNavigate: () => void }) {
  return (
    <Link to={entry.to} onClick={onNavigate} aria-current={current ? 'page' : undefined} className={cn(NAV_ITEM, current ? NAV_ACTIVE : NAV_IDLE)}>
      <Icon name={entry.icon} />
      <span className="truncate">{entry.label}</span>
    </Link>
  )
}

/** The one-time offer of the guided menu. Nothing changes until the learner chooses. */
function GuidedOffer() {
  const mode = useNavMode()
  const closed = useGuidedOfferClosed()
  if (mode === 'guided' || closed) return null
  return (
    <section aria-label="Guided menu" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-accent-soft px-4 py-2 text-[13px]">
      <p className="min-w-0 flex-1">
        <strong>A simpler menu is available:</strong> Home, Learn, Practise, Assess, My Progress and AI Coach. The same pages and progress; you can switch back at any time.
      </p>
      <span className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => setNavMode('guided')}>
          Try the guided menu
        </Button>
        <Button size="sm" variant="ghost" onClick={closeGuidedOffer}>
          Keep the full menu
        </Button>
      </span>
    </section>
  )
}

function ThemeToggle() {
  const theme = useApp((s) => s.settings.theme)
  const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light'
  const label = { light: 'Light theme', dark: 'Dark theme', system: 'System theme' }[theme]
  return (
    <button type="button" onClick={() => updateSettings({ theme: next })} className="inline-flex h-8 items-center gap-1.5 rounded px-2 text-[13px] text-muted hover:bg-surface-2 hover:text-fg" title={`${label}. Click for ${next}.`}>
      <Icon name={theme === 'dark' ? 'moon' : 'sun'} />
      <span>{label}</span>
    </button>
  )
}

function StorageBanner() {
  const storage = useApp((s) => s.storage)
  const saveError = useApp((s) => s.saveError)
  if (saveError) {
    return (
      <div role="alert" className="border-b border-bad bg-bad-soft px-4 py-2 text-[13px]">
        <strong>Saving failed:</strong> {saveError} Export your progress from Settings to keep a copy.
        <button type="button" className="ml-2 underline" onClick={() => useApp.setState({ saveError: null })}>
          Dismiss
        </button>
      </div>
    )
  }
  if (storage === 'memory') {
    return (
      <div role="status" className="border-b border-warn bg-warn-soft px-4 py-2 text-[13px]">
        <strong>Progress is not being saved.</strong> This browser refused local storage (some private-browsing modes do this). Everything is lost when the tab closes unless you export it from Settings.
      </div>
    )
  }
  return null
}

export function Shell() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const location = useLocation()
  const focusPref = useFocusLayout()
  const navigate = useNavigate()
  const main = useRef<HTMLElement>(null)
  const pendingG = useRef(0)

  // A navigation closes the mobile menu. Adjusted during render, so no frame shows it open.
  const [menuFor, setMenuFor] = useState(location.pathname)
  if (menuFor !== location.pathname) {
    setMenuFor(location.pathname)
    setMenuOpen(false)
  }

  // Each page is titled after its main heading (index.html holds the application's name).
  useEffect(() => (main.current ? syncTitleWithHeading(main.current, 'Senior Backend Academy') : undefined), [])

  // Move focus to the page on navigation so screen-reader users hear the new page.
  useEffect(() => {
    main.current?.focus({ preventScroll: true })
    window.scrollTo?.({ top: 0 })
  }, [location.pathname])

  const keys: Record<string, () => void> = {
    'mod+k': () => setSearchOpen(true),
    '/': () => setSearchOpen(true),
    g: () => {
      pendingG.current = Date.now()
    },
  }
  useHotkeys(keys)
  // "g" followed by a letter jumps to a page. Handled separately so it never clashes with page shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!pendingG.current || Date.now() - pendingG.current > 1200 || e.ctrlKey || e.metaKey || e.altKey) return
      const target = [...NAV, ...SECONDARY_NAV].find((n) => n.key === e.key.toLowerCase())
      pendingG.current = 0
      if (target) {
        e.preventDefault()
        e.stopImmediatePropagation()
        navigate(target.to)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [navigate])

  const mode = useNavMode()
  const hub = hubFor(location.pathname)
  const closeMenu = () => setMenuOpen(false)

  const guidedNav = (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-3">
      <ul className="space-y-0.5">
        {GUIDED_NAV.map((entry) => (
          <li key={entry.to}>
            <GuidedItem entry={entry} current={hub === entry.hub} onNavigate={closeMenu} />
          </li>
        ))}
      </ul>
      <ul className="mt-4 space-y-0.5 border-t border-line pt-3">
        <li>
          <NavItem entry={NAV.find((n) => n.to === '/settings')!} onNavigate={closeMenu} />
        </li>
        <li>
          <button type="button" onClick={() => setNavMode('explore')} className={cn(NAV_ITEM, NAV_IDLE, 'w-full')}>
            <Icon name="layers" />
            <span className="truncate">Explore everything</span>
          </button>
        </li>
      </ul>
      <p className="mt-2 px-2.5 text-xs text-muted">Shows the full menu of every page. The same pages and progress either way.</p>
    </nav>
  )

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <img src="./favicon.svg" alt="" width={24} height={24} />
        <span className="text-sm font-semibold tracking-tight">Senior Backend Academy</span>
      </div>
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="mx-3 mb-3 flex h-9 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-[13px] text-muted hover:border-line-strong"
      >
        <Icon name="search" />
        <span className="flex-1 text-left">Search</span>
        <Kbd>Ctrl K</Kbd>
      </button>
      {mode === 'guided' ? guidedNav : <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.id} className={group.title ? 'mt-4' : undefined}>
            {group.title && (
              <p id={`nav-${group.id}`} className="mb-1 px-2.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                {group.title}
              </p>
            )}
            <ul className="space-y-0.5" aria-labelledby={group.title ? `nav-${group.id}` : undefined}>
              {group.entries.map((entry) => (
                <li key={entry.to}>
                  <NavItem entry={entry} onNavigate={() => setMenuOpen(false)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="mt-5 mb-1 px-2.5 text-[11px] font-semibold tracking-wide text-muted uppercase">More</p>
        <ul className="space-y-0.5">
          {SECONDARY_NAV.map((entry) => (
            <li key={entry.to}>
              <NavItem entry={entry} onNavigate={() => setMenuOpen(false)} />
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setNavMode('guided')} className={cn(NAV_ITEM, NAV_IDLE, 'w-full')}>
              <Icon name="layers" />
              <span className="truncate">Guided menu</span>
            </button>
          </li>
        </ul>
        {/* A fade at the bottom shows that the list continues below the fold (Settings, More). */}
        <div aria-hidden="true" className="pointer-events-none sticky bottom-0 -mb-3 h-8 bg-linear-to-t from-surface to-transparent" />
      </nav>}
      <div className="flex flex-wrap items-center gap-1 border-t border-line px-3 py-2">
        <ThemeToggle />
        <SyncIndicator />
      </div>
    </div>
  )

  // The focus layout hides the sidebar on wide screens during a lesson or a session; search, theme
  // and sync stay in a slim bar (narrow screens already keep the menu behind a button).
  const focused = focusPref && isFocusPage(location.pathname)

  return (
    <div className={cn('min-h-dvh', !focused && 'lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]')}>
      <a href="#main" onClick={(e) => (e.preventDefault(), main.current?.focus())} className="sr-only z-50 rounded bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      {focused ? (
        <div className="sticky top-0 z-30 hidden h-12 items-center gap-2 border-b border-line bg-surface px-4 lg:flex">
          <Button variant="ghost" size="sm" icon="menu" onClick={() => setFocusLayout(false)}>
            Show menu
          </Button>
          <span className="flex-1 truncate text-sm font-semibold">Senior Backend Academy</span>
          <SyncIndicator />
          <ThemeToggle />
          <Button variant="ghost" size="sm" icon="search" aria-label="Search" onClick={() => setSearchOpen(true)} />
        </div>
      ) : (
        <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface lg:block">{sidebar}</aside>
      )}

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-3 lg:hidden">
        <Button variant="ghost" size="sm" icon="menu" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} />
        <span className="flex-1 truncate text-sm font-semibold">Senior Backend Academy</span>
        <SyncIndicator />
        <Button variant="ghost" size="sm" icon="search" aria-label="Search" onClick={() => setSearchOpen(true)} />
      </header>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface shadow-xl">
            <div className="absolute top-3 right-3">
              <Button variant="ghost" size="sm" icon="close" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />
            </div>
            {sidebar}
          </div>
        </div>
      )}

      <div className="min-w-0">
        <StorageBanner />
        <GuidedOffer />
        <main id="main" ref={main} tabIndex={-1} data-route={location.pathname} className="mx-auto max-w-6xl px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<p className="text-sm text-muted" role="status" data-loading>Loading…</p>}>
            <Outlet />
            <AfterFirstPage />
          </Suspense>
        </main>
      </div>
      {searchOpen && <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </div>
  )
}

/** Rendered with the page inside the same Suspense boundary, so its effect runs once the first page is shown. */
function AfterFirstPage() {
  useEffect(() => {
    startBackgroundWork()
    startCrossTab()
  }, [])
  return null
}
