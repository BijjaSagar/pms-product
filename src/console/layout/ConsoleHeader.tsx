import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { ProfileMenu } from '../../shared/components/layout/ProfileMenu';
import { useDismiss } from '../../shared/hooks/useDismiss';
import { IconButton } from '../../shared/components/ui/primitives';
import { FullscreenToggle } from '../../shared/components/layout/FullscreenToggle';
import { displayError } from '../../shared/services/errors';
import { toast } from '../../shared/utils/toast';
import { ChangePasswordDialog } from '../../shared/features/auth/ChangePasswordDialog';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { CONSOLE_NAMES } from './consoleNav';
import type { UserRoleKey } from '../../shared/services/authApi';

/** The console's top bar: the screen title and the signed-in person's account menu. */
export function ConsoleHeader({
  role,
  onMenu,
  onOpenThemes,
}: {
  role: Exclude<UserRoleKey, 'STAFF' | 'POS'>;
  onMenu: () => void;
  onOpenThemes: () => void;
}) {
  const { me, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const close = () => setMenuOpen(false);
  const dismissRef = useDismiss(close);

  return (
    <>
      <header className="relative z-30 flex-none border-b border-hairline bg-surface">
        <div className="flex h-(--bar-h) w-full items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <IconButton onClick={onMenu} aria-label="Open menu" className="flex-none lg:hidden">
              <Lucide.Menu size={20} />
            </IconButton>
            <p className="truncate text-title font-semibold text-ink">{CONSOLE_NAMES[role].console}</p>
          </div>

          <div className="flex flex-none items-center gap-2">
            <FullscreenToggle />
            <ProfileMenu
              open={menuOpen}
              onToggle={() => setMenuOpen((open) => !open)}
              containerRef={menuOpen ? dismissRef : undefined}
              fullName={me?.user.fullName ?? CONSOLE_NAMES[role].role}
              email={me?.user.email ?? null}
              roleName={CONSOLE_NAMES[role].role}
              propertyName={null}
              otherProperties={[]}
              // An owner company has one Relationship Manager, so any of its properties names them.
              manager={role === 'OWNER' ? (me?.user.propertyMemberships.find((m) => m.property.relationshipManager)?.property.relationshipManager ?? null) : undefined}
              onThemes={() => {
                close();
                onOpenThemes();
              }}
              onChangePassword={() => {
                close();
                setPasswordOpen(true);
              }}
              onSwitchProperty={close}
              onSignOut={() => {
                close();
                void logout().catch((error: unknown) => toast('Sign out failed', { detail: displayError(error), tone: 'danger' }));
              }}
            />
          </div>
        </div>
      </header>

      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </>
  );
}
