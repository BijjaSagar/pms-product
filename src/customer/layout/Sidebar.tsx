import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer';
import * as Lucide from 'lucide-react';
import { NAV_SECTIONS, sectionOf } from '../../shared/config/navigation';
import type { ViewId } from '../../shared/config/navigation';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { RailBrand } from '../../shared/components/layout/Rail';
import { NAV_ICONS, SECTION_ICONS } from './navIcons';
import { Button, IconButton, ListItem } from '../../shared/components/ui/primitives';

function NavIcon({ id, className = 'flex-none' }: { id: ViewId; className?: string }) {
  const Icon = NAV_ICONS[id] || Lucide.CircleDot;
  return <Icon className={className} size={18} aria-hidden="true" />;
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
  const spot = useRef<HTMLSpanElement>(null);
  // Keeps the open page visible in a menu longer than the window.
  useEffect(() => {
    if (selected) spot.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  return (
    <ListItem
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'page' : undefined}
      className="pms-nav-item"
    >
      <span ref={spot} className="flex-none scroll-my-3">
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

/** An icon button keeps a 16px slot for its icon; the rail's icons are larger, so they may pass it. */
const RAIL_ICON = '!max-w-none flex-none';

/** Where a tooltip or flyout starts: just past the rail, whatever the size of the button it belongs to. */
const besideRail = (el: HTMLElement) => (el.closest('aside') ?? el).getBoundingClientRect().right + 4;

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
      x: besideRail(e.currentTarget),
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
        x: besideRail(e.currentTarget),
        y: Math.max(16, Math.min(window.innerHeight - 440, rect.top - 12)),
      });
    }
  };

  // ================= EXPANDED FULL PANEL (Used when expanded or inside mobile drawer) =================
  const fullPanel = (
    <div className="flex h-full flex-col">
      <RailBrand
        onHome={() => go(home.id)}
        homeLabel={home.label}
        trailing={(
          <Button variant="bare" onClick={toggleCollapsed} title="Collapse to icons (Ctrl+\)" aria-label="Collapse to icons" className="pms-icon-quiet hidden lg:inline-flex">
            <Lucide.ChevronsLeft size={18} />
          </Button>
        )}
      />

      {/* Nav Menu Items */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="Primary">
        <ul className="flex flex-col gap-0.5">
          {visibleSections.map((section) => {
            const open = openSections.includes(section.title);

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
              <li key={section.title} className="mt-2 first:mt-0">
                <ListItem
                  type="button"
                  onClick={() => toggleSection(section.title)}
                  aria-expanded={open}
                  className="justify-between text-label font-medium text-ink-muted hover:text-ink"
                >
                  <span>{section.title}</span>
                  <Lucide.ChevronDown
                    size={16}
                    className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                  />
                </ListItem>
                {open ? (
                  <ul className="flex flex-col gap-0.5">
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
      <div className="flex flex-col gap-0.5 border-t border-border p-2">
        {onOpenThemes && (
          <ListItem
            type="button"
            onClick={onOpenThemes}
            className="pms-nav-item"
          >
            <Lucide.Palette size={18} />
            <span>Theme colours</span>
          </ListItem>
        )}
        <ListItem
          type="button"
          onClick={toggleCollapsed}
          className="pms-nav-item !hidden lg:!flex"
        >
          <Lucide.ChevronsLeft size={18} />
          <span>Collapse sidebar</span>
        </ListItem>
      </div>
    </div>
  );

  // ================= COMPACT ICON RAIL (Desktop Default) =================
  const compactRail = (
    <div className="flex h-full flex-col items-center justify-between">
      {/* 1. Top Brand Logo */}
      <div className="flex h-(--bar-h) w-full flex-none items-center justify-center border-b border-border">
        <Button variant="bare"
          onClick={() => go(home.id)}
          onMouseEnter={(e) => handleMouseEnter(e, 'Hotel PMX', `Go to ${home.label}`, 'PMS')}
          onMouseLeave={handleMouseLeave}
          className="flex h-8 w-8 flex-none items-center justify-center rounded-control cursor-pointer bg-primary text-primary-foreground"
          aria-label="Hotel PMX Home"
        >
          <Lucide.Hotel size={18} aria-hidden="true" />
        </Button>
      </div>

      {/* 2. Middle Icon Navigation Rail */}
      <nav className="flex-1 w-full overflow-y-auto px-2 py-2 flex flex-col items-center gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Icon navigation">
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
                  className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full bg-primary"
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
                <Icon size={20} className={RAIL_ICON} aria-hidden="true" />
              </IconButton>
            </div>
          );
        })}
      </nav>

      {/* 3. Bottom Utility Actions */}
      <div className="flex w-full flex-none flex-col items-center justify-center gap-1 border-t border-border py-2">
        {/* Theme Swatcher Trigger */}
        {onOpenThemes && (
          <IconButton variant="plain"
            type="button"
            onClick={onOpenThemes}
            onMouseEnter={(e) => handleMouseEnter(e, 'Hotel theme', 'Switch between 9 colour palettes', 'Theme')}
            onMouseLeave={handleMouseLeave}
            className="!h-8 !w-8 flex items-center justify-center transition-colors hover:bg-subtle cursor-pointer text-ink-secondary hover:text-ink"
            aria-label="Change theme"
          >
            <Lucide.Palette size={18} className={RAIL_ICON} />
          </IconButton>
        )}

        {/* Expand Sidebar Toggle */}
        <IconButton variant="plain"
          type="button"
          onClick={toggleCollapsed}
          onMouseEnter={(e) => handleMouseEnter(e, 'Expand sidebar', 'Show full navigation (Ctrl+\\)', 'Shortcut')}
          onMouseLeave={handleMouseLeave}
          className="!h-8 !w-8 flex items-center justify-center transition-colors hover:bg-subtle cursor-pointer text-ink-secondary hover:text-ink"
          aria-label="Expand sidebar"
        >
          <Lucide.ChevronsRight size={18} className={RAIL_ICON} />
        </IconButton>
      </div>
    </div>
  );

  return (
    <>
      {/* The desktop rail is either icons only or the full menu. */}
      <aside
        className={`pms-rail hidden flex-none self-start lg:sticky lg:top-0 lg:block lg:h-screen transition-[width] duration-200 ease-in-out ${collapsed ? 'w-(--rail-min-w)' : 'w-(--rail-w)'
          }`}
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
            <div className="rounded-control bg-ink px-2 py-2 text-left text-surface shadow-md">
              <div className="flex items-center gap-2">
                <span className="text-label font-medium">
                  {tooltip.title}
                </span>
                {tooltip.badge && (
                  <span className="text-label opacity-70">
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
              className="fixed z-[9990] w-[310px] max-w-[calc(100vw-1rem)] overflow-hidden rounded-card border border-hairline bg-surface text-ink shadow-lg duration-150"
              style={{
                left: `${flyout.x}px`,
                top: `${flyout.y}px`,
              }}
            >
              {/* Flyout Header */}
              <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
                <div className="flex items-center gap-2">
                  <SectionIcon size={18} className="text-ink-secondary" aria-hidden="true" />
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
                      className={`flex w-full items-start gap-2 text-left transition-colors cursor-pointer ${isItemActive ? '!bg-primary/10 text-primary' : 'text-ink hover:bg-subtle'}`}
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
        <Drawer isOpen onOpenChange={onClose} label="Navigation" side="start" width="min(86vw, 320px)" padding={0} className="pms-rail pms-dialog">
          <DrawerHeader title="Menu" onOpenChange={onClose} hasDivider className="pms-dialog-head" />
          <div className="min-h-0 flex-1">{fullPanel}</div>
        </Drawer>
      ) : null}
    </>
  );
}
