import { useEffect, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type NavDestination = 'home' | 'movies' | 'tv';

interface NavbarProps {
  activeRoute: NavDestination | 'category' | 'detail';
  onNavigate: (destination: NavDestination) => void;
  onOpenSearch: () => void;
}

const NAV_ITEMS: { id: NavDestination; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'movies', label: 'Movies' },
  { id: 'tv', label: 'TV Shows' },
];

export function Navbar({ activeRoute, onNavigate, onOpenSearch }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (dest: NavDestination) => {
    setMobileMenuOpen(false);
    onNavigate(dest);
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-3 pt-2.5 sm:px-6 sm:pt-3">
      <div
        className={`pointer-events-auto relative mx-auto max-w-[1400px] rounded-full border transition-[background-color,border-color,box-shadow] duration-300 ${
          scrolled || mobileMenuOpen
            ? 'bg-[#12141C]/26 border-white/[0.20] backdrop-blur-lg backdrop-saturate-[1.35] shadow-[0_12px_32px_-14px_rgba(0,0,0,0.38)]'
            : 'bg-[#12141C]/18 border-white/[0.18] backdrop-blur-md backdrop-saturate-[1.25] shadow-[0_8px_28px_-14px_rgba(0,0,0,0.28)]'
        }`}
      >
        <div className="flex h-14 items-center justify-between gap-4 px-5 sm:gap-8 sm:px-6 lg:px-7">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="font-[family-name:var(--font-display)] text-xl font-bold tracking-[0.06em] text-[#F2F3F7] transition-all duration-200 hover:opacity-85 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#647CFF] rounded-sm"
            aria-label="CineZick Home"
          >
            <span>Cine</span>
            <span className="text-[#647CFF]">Zick</span>
          </button>

          {/* Zone 2: Clean matte navigation links */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition-all duration-200 active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] ${
                    isActive
                      ? 'bg-white/[0.15] text-white'
                      : 'text-[#DDE1EE] hover:bg-white/[0.09] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install + Search + Mobile menu toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex">
              <PWAInstallButton variant="navbar" />
            </div>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search movies and TV shows"
              className="flex h-9 items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.10] px-3.5 text-sm font-medium text-white transition-all duration-200 hover:border-[#647CFF]/65 hover:bg-white/[0.16] active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
            >
              <Search className="h-4 w-4 text-[#DDE1EE]" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.10] text-white transition-all duration-200 hover:bg-white/[0.16] active:scale-[0.94] md:hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Clean matte blurred mobile menu */}
      {mobileMenuOpen && (
        <nav
          className="pointer-events-auto mx-auto mt-2 max-w-[1400px] rounded-3xl border border-white/[0.20] bg-[#12141C]/34 p-2.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.48)] backdrop-blur-xl backdrop-saturate-[1.35] md:hidden animate-menu-in"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex h-11 items-center rounded-2xl px-4 text-left text-base font-medium transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-white/[0.15] text-white'
                      : 'text-[#DDE1EE] hover:bg-white/[0.09] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <div className="sm:hidden">
              <PWAInstallButton
                variant="menu"
                onAction={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
