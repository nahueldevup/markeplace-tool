import { createRootRoute, Link, Outlet } from '@tanstack/react-router'
import type { ComponentType, SVGProps } from 'react'
import { useState } from 'react'
import {
  IconClipboardList,
  IconDashboard,
  IconImage,
  IconLayers,
  IconLogo,
  IconMegaphone,
  IconMenu,
  IconPackage,
  IconShieldCheck,
  IconUsers,
  IconX,
} from '../components/icons'

export const Route = createRootRoute({
  component: RootLayout,
})

type NavItem = {
  to: string
  label: string
  exact: boolean
  icon: ComponentType<SVGProps<SVGSVGElement>>
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Inicio', exact: true, icon: IconDashboard },
  { to: '/catalogo', label: 'Catálogo', exact: false, icon: IconPackage },
  { to: '/vendedores', label: 'Vendedores', exact: false, icon: IconUsers },
  { to: '/stock', label: 'Stock', exact: false, icon: IconLayers },
  { to: '/imagenes', label: 'Imágenes', exact: false, icon: IconImage },
  { to: '/publicaciones', label: 'Publicaciones', exact: false, icon: IconMegaphone },
  { to: '/bitacora', label: 'Bitácora', exact: false, icon: IconClipboardList },
]

const navLinkClassName =
  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition-colors outline-none hover:bg-surface-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/40 data-[status=active]:bg-accent-soft data-[status=active]:font-semibold data-[status=active]:text-accent-soft-foreground'

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link to="/" onClick={onNavigate} className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-accent/70 text-accent-foreground shadow-lg shadow-accent/25">
        <IconLogo className="size-5" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[15px] font-semibold tracking-tight text-foreground">
          Kova Manager
        </span>
        <span className="text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
          Centro comercial
        </span>
      </span>
    </Link>
  )
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        return (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.exact }}
            onClick={onNavigate}
            className={navLinkClassName}
          >
            <Icon className="size-[18px] shrink-0" />
            {item.label}
          </Link>
        )
      })}
    </div>
  )
}

function ManualNotice() {
  return (
    <div className="rounded-2xl border border-border/70 bg-surface-secondary/60 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <IconShieldCheck className="size-4 text-accent" />
        Publicación manual asistida
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        Kova no publica ni envía nada automáticamente. Cada cambio queda registrado en la bitácora.
      </p>
    </div>
  )
}

function RootLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:shadow-lg"
      >
        Saltar al contenido
      </a>

      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border/70 bg-surface lg:flex">
        <div className="px-5 pt-6 pb-5">
          <Brand />
        </div>
        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Espacio de trabajo
          </p>
          <NavLinks />
        </nav>
        <div className="p-4">
          <ManualNotice />
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border/70 bg-surface/85 px-4 py-3 backdrop-blur-xl lg:hidden">
          <Brand />
          <button
            type="button"
            aria-label="Abrir navegación"
            onClick={() => setMobileOpen(true)}
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-surface text-foreground transition-colors hover:bg-surface-secondary"
          >
            <IconMenu className="size-5" />
          </button>
        </header>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Cerrar navegación"
              className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Navegación"
              className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 px-1 pb-5">
                <Brand onNavigate={() => setMobileOpen(false)} />
                <button
                  type="button"
                  aria-label="Cerrar navegación"
                  onClick={() => setMobileOpen(false)}
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 text-muted transition-colors hover:bg-surface-secondary hover:text-foreground"
                >
                  <IconX className="size-4" />
                </button>
              </div>
              <nav aria-label="Navegación móvil" className="flex-1 overflow-y-auto">
                <NavLinks onNavigate={() => setMobileOpen(false)} />
              </nav>
              <div className="pt-4">
                <ManualNotice />
              </div>
            </div>
          </div>
        ) : null}

        <main
          id="contenido"
          className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
