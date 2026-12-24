import type { LucideIcon } from 'lucide-react';

export function ComingSoonPanel({ title, description, icon: Icon }: { title: string; description: string; icon: LucideIcon }) {
  return (
    <section className="flex flex-col items-center px-4 py-16 text-center" aria-label={title}>
      <Icon size={20} className="flex-none text-ink-secondary" aria-hidden="true" />
      <h2 className="mt-3 text-title font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-sm text-label text-ink-secondary">{description}</p>
      <p className="mt-3 text-label text-ink-secondary">Not available yet.</p>
    </section>
  );
}
