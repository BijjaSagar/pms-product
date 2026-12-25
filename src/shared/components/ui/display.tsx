import type { HTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Avatar as AstryxAvatar } from '@astryxdesign/core/Avatar';
import type { AvatarSize } from '@astryxdesign/core/Avatar';
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge';
import { Card as AstryxCard } from '@astryxdesign/core/Card';
import type { BadgeTone } from '../../utils/status';
import { TONE_CLASSES, TONE_VARS } from '../../theme/tone';
import { IconButton } from './primitives';

export function Badge({
  tone,
  children,
  dot = false,
}: {
  tone: BadgeTone;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <AstryxBadge
      label={children}
      icon={dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : undefined}
      className={`pms-badge ${TONE_CLASSES[tone].badge}`}
    />
  );
}

export function Card({
  children,
  className = '',
  hover = false,
  ...rest
}: {
  children?: ReactNode;
  className?: string;
  hover?: boolean;
} & Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'children' | 'style'>) {
  return (
    <AstryxCard {...rest} className={`pms-card pms-pad min-w-0 ${hover ? 'pms-card-hover pms-card-interactive' : ''} ${className}`}>
      {children}
    </AstryxCard>
  );
}

/** The header row of a card. It runs to the card's edges, with the card's actions at the far end. */
export function CardTitle({
  title,
  subtitle,
  action,
  badge,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="pms-card-head">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h2 className="text-title font-semibold text-ink">{title}</h2>
        {badge}
        {subtitle ? <p className="text-label text-ink-secondary">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function TableContainer({
  children,
  className = '',
  busy = false,
}: {
  children: ReactNode;
  className?: string;
  /** The rows are being loaded again: they stay, dimmed. */
  busy?: boolean;
}) {
  return (
    <div className={`pms-table-container min-w-0 overflow-hidden ${busy ? 'opacity-60' : ''} ${className}`} aria-busy={busy}>
      <div className="pms-table-scroll w-full min-w-0">{children}</div>
    </div>
  );
}

export function TableActionBtn({
  icon: Icon,
  onClick,
  title,
  variant = 'default',
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  onClick?: () => void;
  title?: string;
  variant?: 'default' | 'danger';
}) {
  return (
    <IconButton onClick={onClick} title={title} className={variant === 'danger' ? 'text-danger-text' : ''}>
      <Icon size={16} />
    </IconButton>
  );
}

const AVATAR_PALETTES = [
  { bg: TONE_VARS.info.bg, text: TONE_VARS.info.text, border: TONE_VARS.info.border },
  { bg: 'var(--color-muted-surface)', text: 'var(--color-primary-text)', border: 'color-mix(in srgb, var(--color-primary) 25%, var(--color-border))' },
  { bg: TONE_VARS.danger.bg, text: TONE_VARS.danger.text, border: TONE_VARS.danger.border },
  { bg: TONE_VARS.success.bg, text: TONE_VARS.success.text, border: TONE_VARS.success.border },
  { bg: TONE_VARS.warning.bg, text: TONE_VARS.warning.text, border: TONE_VARS.warning.border },
  { bg: 'color-mix(in srgb, var(--color-soft) 24%, var(--color-surface))', text: 'var(--color-dark-accent)', border: 'color-mix(in srgb, var(--color-dark-accent) 22%, var(--color-border))' },
  { bg: TONE_VARS.neutral.bg, text: TONE_VARS.neutral.text, border: TONE_VARS.neutral.border },
];

function getAvatarPalette(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_PALETTES.length;
  return AVATAR_PALETTES[index];
}

export function Avatar({ name, size = 24 }: { name: string; size?: AvatarSize }) {
  const palette = getAvatarPalette(name);
  return (
    <span aria-hidden="true" className="pms-avatar flex-none" style={{ '--avatar-bg': palette.bg, '--avatar-ink': palette.text, '--avatar-line': palette.border } as CSSProperties}>
      <AstryxAvatar name={name || 'U'} size={size} tooltip={false} />
    </span>
  );
}
