import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as Lucide from 'lucide-react';
import { NAV_SECTIONS, sectionOf } from '../../shared/config/navigation';
import type { ViewId } from '../../shared/config/navigation';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { NAV_ICONS, SECTION_ICONS } from './navIcons';
import { Backdrop, Button, IconButton, ListItem } from '../../shared/components/ui/primitives';

function NavIcon({ id, className = 'flex-none' }: { id: ViewId; className?: string }) {
  const Icon = NAV_ICONS[id] || Lucide.CircleDot;
  return <Icon className={className} size={16} aria-hidden="true" />;
}

function NavButton({
  id,
  label,
  selected,
  onSelect,
}: {
  id: ViewId;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <ListItem
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'page' : undefined}
      className={`flex w-full items-center gap-2 text-left text-body font-medium transition-colors cursor-pointer ${
        selected ? '!bg-primary/10 text-primary' : 'text-ink hover:bg-subtle'
      }`}
    >
      <span className={selected ? 'flex-none' : 'flex-none text-ink-secondary'}>
        <NavIcon id={id} />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </ListItem>
  );
}

interface TooltipData {
  x: number;
  y: number;
  title: string;
  hint?: string;
  badge?: string;
}

interface FlyoutData {
  sectionTitle: string;
  x: number;
  y: number;
}

export function Sidebar({
  active,
  onNavigate,
  mobileOpen,
  onClose,
  onOpenThemes,
}: {
  active: ViewId;
  onNavigate: (v: ViewId) => void;
  mobileOpen: boolean;
  onClose: () => void;
  onOpenThemes?: () => void;
}) {
  const { canOpen, home } = useAuth();

  // Collapsed compact mode state (persisted) - defaults to true (compact icon-based sidebar)
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pms_sidebar_collapsed');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pms_sidebar_collapsed', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setFlyout(null);
    setTooltip(null);
  };

  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const [flyout, setFlyout] = useState<FlyoutData | null>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  const [openSections, setOpenSections] = useState<string[]>(() => NAV_SECTIONS.map((s) => s.title));

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => canOpen(item.id)),
  })).filter((section) => section.items.length > 0);

  const toggleSection = (title: string) => {
    setOpenSections((prev) => (prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title]));
  };

  const go = (v: ViewId) => {
    const section = sectionOf(v);
    setOpenSections((prev) => (prev.includes(section) ? prev : [...prev, section]));
    onNavigate(v);
    onClose();
    setFlyout(null);
    setTooltip(null);
  };

  // Keyboard shortcut listener (Ctrl+\ or Escape) and click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (flyoutRef.current && !flyoutRef.current.contains(e.target as Node)) {
        setFlyout(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFlyout(null);
        setTooltip(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        toggleCollapsed();
      }
    };

    if (flyout) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [flyout]);

  const handleMouseEnter = (
    e: React.MouseEvent<HTMLElement>,
    title: string,
    hint?: string,
    badge?: string
  ) => {
    if (flyout?.sectionTitle === title) {
      setTooltip(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      x: rect.right + 12,
      y: rect.top + rect.height / 2,
      title,
      hint,
      badge,
    });
  };

  const handleMouseLeave = () => {
    setTooltip(null);
  };

  const handleSectionClick = (
    e: React.MouseEvent<HTMLElement>,
    section: (typeof visibleSections)[number]
  ) => {
    if (section.items.length === 1) {
      go(section.items[0].id);
      setFlyout(null);
      setTooltip(null);
      return;
    }

    if (flyout?.sectionTitle === section.title) {
      setFlyout(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setTooltip(null);
      setFlyout({
        sectionTitle: section.title,
        x: rect.right + 10,
        y: Math.max(16, Math.min(window.innerHeight - 440, rect.top - 12)),
      });
    }
  };

  // ================= EXPANDED FULL PANEL (Used when expanded or inside mobile drawer) =================
  const fullPanel = (
    <div className="flex h-full flex-col bg-surface text-ink" style={{ background: 'var(--color-sidebar)' }}>
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b px-4 pb-4 pt-5 border-border">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => go(home.id)}
            className="flex h-10 w-10 items-center justify-center rounded-lg font-brand text-title font-semibold cursor-pointer bg-primary text-primary-foreground"
            aria-label={home.label}
          >
            T
          </button>
          <div className="min-w-0">
            <p className="font-brand truncate text-disp2 font-semibold leading-none text-ink">
              Hotel PMX
            </p>
            <p className="mt-1 text-label font-medium text-ink-secondary">
              Hotel PMS
            </p>
          </div>
        </div>

        {/* Collapse button on desktop */}
        <button
          type="button"
          onClick={toggleCollapsed}
          title="Collapse to icon sidebar (Ctrl+\)"
          className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-subtle hover:text-ink transition-colors cursor-pointer"
        >
          <Lucide.ChevronsLeft size={16} />
        </button>
      </div>

      {/* Nav Menu Items */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-label="Primary">
        <ul className="flex flex-col gap-0.5">
          {visibleSections.map((section) => {
            const open = openSections.includes(section.title);
            const SectionIcon = SECTION_ICONS[section.title] || Lucide.Layers;

            if (section.title === 'Overview') {
              return (
                <li key={section.title}>
                  <ul className="flex flex-col gap-0.5">
                    {section.items.map((item) => (
                      <li key={item.id}>
                        <NavButton id={item.id} label={item.label} selected={item.id === active} onSelect={() => go(item.id)} />
                      </li>
                    ))}
                  </ul>
                </li>
              );
            }

            return (
              <li key={section.title} className="mt-4 first:mt-0">
                <ListItem
                  type="button"
                  onClick={() => toggleSection(section.title)}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between text-left text-label font-medium text-ink-secondary transition-colors cursor-pointer hover:bg-subtle"
                >
                  <span className="flex items-center gap-2">
                    <SectionIcon size={16} aria-hidden="true" />
                    <span>{section.title}</span>
                  </span>
                  <Lucide.ChevronDown
                    size={16}
                    className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                  />
                </ListItem>
                {open ? (
                  <ul className="mt-1 flex flex-col gap-0.5 pl-2">
                    {section.items.map((item) => (
                      <li key={item.id}>
                        <NavButton id={item.id} label={item.label} selected={item.id === active} onSelect={() => go(item.id)} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer controls in full panel */}
      <div className="border-t p-3 flex flex-col gap-2 border-border">
        {onOpenThemes && (
          <ListItem
            type="button"
            onClick={onOpenThemes}
            className="flex items-center gap-2 text-label font-medium text-ink hover:bg-subtle transition-colors cursor-pointer"
          >
            <Lucide.Palette size={16} className="text-[var(--color-primary)]" />
            <span>Theme colors</span>
          </ListItem>
        )}
        <ListItem
          type="button"
          onClick={toggleCollapsed}
          className="items-center gap-2 rounded-md px-3 py-2 text-label font-medium text-ink-secondary hover:bg-subtle hover:text-ink transition-colors cursor-pointer !hidden lg:!flex"
        >
          <Lucide.ChevronsLeft size={16} />
          <span>Collapse sidebar</span>
        </ListItem>
      </div>
    </div>
  );

  // ================= COMPACT ICON RAIL (Desktop Default) =================
  const compactRail = (
    <div className="flex h-full flex-col items-center justify-between bg-surface" style={{ background: 'var(--color-sidebar)' }}>
      {/* 1. Top Brand Logo */}
      <div className="flex h-16 w-full items-center justify-center border-b border-border">
        <button
          type="button"
          onClick={() => go(home.id)}
          onMouseEnter={(e) => handleMouseEnter(e, 'Hotel PMX', `Go to ${home.label}`, 'PMS')}
          onMouseLeave={handleMouseLeave}
          className="flex h-10 w-10 items-center justify-center rounded-lg font-brand text-title font-semibold cursor-pointer bg-primary text-primary-foreground"
          aria-label="Hotel PMX Home"
        >
          T
        </button>
      </div>

      {/* 2. Middle Icon Navigation Rail */}
      <nav className="flex-1 w-full overflow-y-auto px-2 py-4 flex flex-col items-center gap-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Icon navigation">
        {visibleSections.map((section) => {
          const isDirectItem = section.items.length === 1;
          const directItem = isDirectItem ? section.items[0] : null;
          const Icon = isDirectItem && directItem ? (NAV_ICONS[directItem.id] || Lucide.LayoutDashboard) : (SECTION_ICONS[section.title] || Lucide.Layers);
          const isSectionActive = section.items.some((i) => i.id === active);
          const isFlyoutOpen = flyout?.sectionTitle === section.title;

          return (
            <div key={section.title} className="relative flex items-center justify-center w-full">
              {/* Active left indicator pill */}
              {isSectionActive && (
                <span
                  className="absolute left-0 top-3 bottom-3 w-0.5 rounded-r-full bg-primary"
                />
              )}

              <IconButton variant="plain"
                type="button"
                onClick={(e) => handleSectionClick(e, section)}
                onMouseEnter={(e) =>
                  handleMouseEnter(
                    e,
                    isDirectItem ? directItem!.label : section.title,
                    isDirectItem ? directItem!.hint : `${section.items.length} views`,
                    isSectionActive ? 'Active' : undefined
                  )
                }
                onMouseLeave={handleMouseLeave}
                aria-label={section.title}
                aria-expanded={isFlyoutOpen}
                className={`!h-11 !w-11 relative flex items-center justify-center transition-colors duration-150 cursor-pointer ${isSectionActive ? '!bg-primary/10 text-primary' : isFlyoutOpen ? '!bg-subtle text-ink' : 'text-ink-secondary hover:bg-subtle hover:text-ink'}`}
              >
                <Icon size={20} aria-hidden="true" />
              </IconButton>
            </div>
          );
        })}
      </nav>

      {/* 3. Bottom Utility Actions */}
      <div className="flex h-20 w-full flex-col items-center justify-center border-t gap-2 py-2 border-border">
        {/* Theme Swatcher Trigger */}
        {onOpenThemes && (
          <IconButton variant="plain"
            type="button"
            onClick={onOpenThemes}
            onMouseEnter={(e) => handleMouseEnter(e, 'Hotel Theme', 'Switch between 9 color palettes', 'Theme')}
            onMouseLeave={handleMouseLeave}
            className="!h-9 !w-9 flex items-center justify-center transition-colors hover:bg-subtle cursor-pointer text-ink-secondary hover:text-ink"
            aria-label="Change theme"
          >
            <Lucide.Palette size={16} />
          </IconButton>
        )}

        {/* Expand Sidebar Toggle */}
        <IconButton variant="plain"
          type="button"
          onClick={toggleCollapsed}
          onMouseEnter={(e) => handleMouseEnter(e, 'Expand Sidebar', 'Show full navigation (Ctrl+\\)', 'Shortcut')}
          onMouseLeave={handleMouseLeave}
          className="!h-8 !w-8 flex items-center justify-center transition-colors hover:bg-subtle cursor-pointer text-ink-secondary hover:text-ink"
          aria-label="Expand sidebar"
        >
          <Lucide.ChevronsRight size={16} />
        </IconButton>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar: Smoothly transitions between compact 72px icon rail and full 260px panel */}
      <aside
        className={`hidden flex-none self-start border-r lg:sticky lg:top-0 lg:block lg:h-screen transition-[width] duration-200 ease-in-out ${collapsed ? 'w-[72px]' : 'w-[260px]'
          }`}
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-sidebar)' }}
      >
        {collapsed ? compactRail : fullPanel}
      </aside>

      {/* Floating Tooltip via Portal */}
      {tooltip &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[9999] flex items-center duration-100"
            style={{
              left: `${tooltip.x}px`,
              top: `${tooltip.y}px`,
              transform: 'translateY(-50%)',
            }}
          >
            <div className="rounded-lg bg-ink px-3 py-2 text-left text-surface shadow-md">
              <div className="flex items-center gap-2">
                <span className="text-label font-medium">
                  {tooltip.title}
                </span>
                {tooltip.badge && (
                  <span className="text-micro opacity-70">
                    {tooltip.badge}
                  </span>
                )}
              </div>
              {tooltip.hint && (
                <p className="mt-0.5 text-label opacity-70">
                  {tooltip.hint}
                </p>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Expandable Menu Items Flyout Panel via Portal */}
      {flyout &&
        (() => {
          const activeSection = visibleSections.find((s) => s.title === flyout.sectionTitle);
          if (!activeSection) return null;
          const SectionIcon = SECTION_ICONS[activeSection.title] || Lucide.Layers;

          return createPortal(
            <div
              ref={flyoutRef}
              className="fixed z-[9990] w-[310px] max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-hairline bg-surface text-ink shadow-lg duration-150"
              style={{
                left: `${flyout.x}px`,
                top: `${flyout.y}px`,
              }}
            >
              {/* Flyout Header */}
              <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
                <div className="flex items-center gap-2">
                  <SectionIcon size={16} className="text-ink-secondary" aria-hidden="true" />
                  <div>
                    <p className="text-body font-semibold text-ink leading-tight">
                      {activeSection.title}
                    </p>
                  </div>
                </div>
                <IconButton variant="plain"
                  type="button"
                  onClick={() => setFlyout(null)}
                  className="!h-6 !w-6 flex items-center justify-center text-ink-secondary hover:bg-border/60 hover:text-ink-secondary transition-colors cursor-pointer"
                  aria-label="Close menu"
                >
                  <Lucide.X size={16} />
                </IconButton>
              </div>

              {/* Flyout Items List */}
              <div className="max-h-[60vh] overflow-y-auto p-2 flex flex-col gap-0.5">
                {activeSection.items.map((item) => {
                  const isItemActive = item.id === active;
                  return (
                    <ListItem
                      key={item.id}
                      type="button"
                      onClick={() => {
                        go(item.id);
                        setFlyout(null);
                        setTooltip(null);
                      }}
                      className={`flex w-full items-start gap-3 text-left transition-colors cursor-pointer ${isItemActive ? '!bg-primary/10 text-primary' : 'text-ink hover:bg-subtle'}`}
                    >
                      <span className={`mt-0.5 flex-none ${isItemActive ? '' : 'text-ink-secondary'}`}>
                        <NavIcon id={item.id} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-medium leading-snug">{item.label}</p>
                        <p className="text-label text-ink-secondary font-normal truncate mt-0.5">
                          {item.hint}
                        </p>
                      </div>
                    </ListItem>
                  );
                })}
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <Backdrop
            type="button"
            aria-label="Close navigation"
            
            style={{ background: 'var(--color-scrim)' }}
            onClick={onClose}
          />
          <aside
            className="pms-overlay-enter absolute left-0 top-0 h-full w-[86vw] max-w-[320px] overflow-hidden rounded-r-[16px] border-r border-border bg-sidebar"
            style={{ boxShadow: 'var(--shadow-2xl)' }}
          >
            <div className="flex items-center justify-between border-b px-4 py-3 lg:hidden border-border">
              <span className="text-label font-semibold text-ink-secondary">Menu</span>
              <Button variant="secondary" type="button" onClick={onClose} aria-label="Close navigation" className="min-w-[38px] cursor-pointer">✕</Button>
            </div>
            <div className="h-[calc(100%-53px)]">{fullPanel}</div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
