'use client';
import { Plus, Tag, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { tagName, type Lead } from '@/lib/api';
import { api } from '@/lib/client';
import { sameTag } from '@/lib/filters';
import { cn } from '@/lib/utils';

export function TagChip({ name, className, children }: { name: string; className?: string; children?: React.ReactNode }) {
  return (
    <span
      className={cn('inline-flex h-5 max-w-36 shrink-0 items-center gap-0.5 rounded-full border bg-muted px-1.5 text-[11px] leading-4 font-medium text-foreground', className)}
      data-testid="tag-chip"
    >
      <span className="truncate">{name}</span>
      {children}
    </span>
  );
}

/** Tags on the lead detail: remove with the x, add by typing (suggestions come from existing tags). */
export function LeadTagEditor({ lead, onChanged }: { lead: Lead; onChanged: (lead: Lead) => void }) {
  const { t } = useI18n();
  const listId = useId();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [known, setKnown] = useState<string[]>([]);

  const tagCount = lead.tags.length;
  useEffect(() => {
    let alive = true;
    api
      .tags()
      .then((r) => alive && setKnown(r.tags.map((x) => x.name)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [tagCount]);

  const run = async (call: () => Promise<{ lead: Lead }>) => {
    setBusy(true);
    try {
      onChanged((await call()).lead);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('tags.failed'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const parsed = tagName.safeParse(draft);
  const add = async () => {
    if (!parsed.success) return;
    if (await run(() => api.addTag(lead.id, { name: parsed.data }))) setDraft('');
  };
  const suggestions = known.filter((k) => !lead.tags.some((own) => sameTag(own, k)));

  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="lead-tags">
      <Tag className="size-3.5 text-muted-foreground" aria-label={t('tags.label')} />
      {lead.tags.map((name) => (
        <TagChip key={name} name={name} className="h-6 pr-0.5 text-xs">
          <button
            type="button"
            onClick={() => void run(() => api.removeTag(lead.id, { name }))}
            disabled={busy}
            aria-label={t('tags.remove', { name })}
            className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </TagChip>
      ))}
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          list={listId}
          placeholder={t('tags.placeholder')}
          aria-label={t('tags.add')}
          maxLength={40}
          className="h-7 w-36 px-2 text-xs md:text-xs"
        />
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <Button type="submit" variant="ghost" size="icon-sm" disabled={busy || !parsed.success} aria-label={t('tags.add')} className="cursor-pointer">
          <Plus />
        </Button>
      </form>
    </div>
  );
}
