'use client';
import { ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { invalidatePlaybooks } from '@/hooks/use-playbooks';
import type { Playbook } from '@/lib/api';
import { api } from '@/lib/client';
import {
  PLAYBOOK_PURPOSES,
  playbookDefinitionSchema,
  type Answers,
  type PlaybookDefinition,
  type PlaybookPurpose,
} from '@/lib/playbook';
import type { MessageKey, Vars } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { PlaybookRunner } from './playbook-runner';

const TEMPLATE: PlaybookDefinition = {
  steps: [
    { id: 'einstieg', title: 'Einstieg', nodes: [{ type: 'say', id: 'hallo', text: 'Guten Tag {{lead.owner}}, hier ist {{me.name}}.' }] },
  ],
};

type Validation = { ok: true; definition: PlaybookDefinition } | { ok: false; errors: string[] };

function validate(text: string, t: (key: MessageKey, vars?: Vars) => string): Validation {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`JSON: ${e instanceof Error ? e.message : t('editor.invalidJson')}`] };
  }
  const r = playbookDefinitionSchema.safeParse(json);
  if (r.success) return { ok: true, definition: r.data };
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.') || t('editor.document')}: ${i.message}`) };
}

export function PlaybookEditor() {
  const { t } = useI18n();
  const [playbooks, setPlaybooks] = useState<Playbook[] | null>(null);
  const [me, setMe] = useState({ name: '' });
  const [selected, setSelected] = useState<number | 'new' | null>(null);
  useEffect(() => {
    api.playbooks().then((r) => {
      setPlaybooks(r.playbooks);
      setMe(r.me);
      setSelected((s) => s ?? r.playbooks[0]?.id ?? 'new');
    }, () => setPlaybooks([]));
  }, []);
  const current = playbooks?.find((p) => p.id === selected) ?? null;

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <header className="flex h-12 shrink-0 items-center gap-3 bg-navy px-4 text-white">
          <Button asChild variant="ghost" size="sm" className="-ml-2 text-white/80 hover:bg-white/10 hover:text-white">
            <Link href="/">
              <ArrowLeft />
              {t('nav.back')}
            </Link>
          </Button>
          <span className="text-sm font-semibold">{t('nav.playbooks')}</span>
        </header>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="shrink-0 border-b md:w-64 md:border-r md:border-b-0">
            <div className="flex gap-1 overflow-x-auto p-2 md:flex-col">
              {playbooks === null && <Skeleton className="h-9 w-full" />}
              {playbooks?.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelected(p.id)}
                  className={cn(
                    'flex shrink-0 flex-col items-start rounded-md px-3 py-2 text-left text-sm hover:bg-muted',
                    selected === p.id && 'bg-accent hover:bg-accent',
                  )}
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {t(`playbook.purpose.${p.purpose}`)} · {t('editor.version', { n: p.version })}
                    {p.edited ? ` · ${t('editor.edited')}` : ''}
                  </span>
                </button>
              ))}
              <Button variant="ghost" size="sm" className="shrink-0 justify-start" onClick={() => setSelected('new')}>
                <Plus />
                {t('editor.new')}
              </Button>
            </div>
          </aside>
          {selected !== null && playbooks !== null && (
            <EditorPane
              key={String(selected)}
              playbook={current}
              me={me}
              onSaved={(p) => {
                invalidatePlaybooks();
                setPlaybooks((all) => [...(all ?? []).filter((x) => x.id !== p.id), p].sort((a, b) => a.id - b.id));
                setSelected(p.id);
              }}
            />
          )}
        </div>
        <Toaster position="bottom-center" />
      </div>
    </TooltipProvider>
  );
}

function EditorPane({ playbook, me, onSaved }: { playbook: Playbook | null; me: { name: string }; onSaved: (p: Playbook) => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(playbook?.name ?? t('editor.new'));
  const [purpose, setPurpose] = useState<PlaybookPurpose>(playbook?.purpose ?? 'other');
  const [text, setText] = useState(() => JSON.stringify(playbook?.definition ?? TEMPLATE, null, 2));
  const [answers, setAnswers] = useState<Answers>({});
  const [saving, setSaving] = useState(false);
  const validation = useMemo(() => validate(text, t), [text, t]);
  const dirty = !playbook || name !== playbook.name || purpose !== playbook.purpose || text !== JSON.stringify(playbook.definition, null, 2);

  const save = async () => {
    if (!validation.ok) return;
    setSaving(true);
    try {
      const body = { name, purpose, definition: validation.definition };
      const res = playbook ? await api.savePlaybook(playbook.id, body) : await api.createPlaybook(body);
      toast.success(t('editor.savedVersion', { n: res.playbook.version }));
      onSaved(res.playbook);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('editor.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-2">
      <section className="flex min-h-0 flex-col gap-3 overflow-y-auto border-b p-4 lg:border-r lg:border-b-0">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <div className="grid gap-1.5">
            <Label htmlFor="pb-name" className="text-xs text-muted-foreground">
              {t('editor.name')}
            </Label>
            <Input id="pb-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs text-muted-foreground">{t('editor.purpose')}</Label>
            <Select value={purpose} onValueChange={(v) => setPurpose(PLAYBOOK_PURPOSES.find((p) => p === v) ?? 'other')}>
              <SelectTrigger className="w-full" aria-label={t('editor.purpose')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {PLAYBOOK_PURPOSES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {t(`playbook.purpose.${p}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex min-h-[24rem] flex-1 flex-col gap-1.5">
          <Label htmlFor="pb-json" className="text-xs text-muted-foreground">
            {t('editor.definition')}
          </Label>
          <textarea
            id="pb-json"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            className="min-h-0 flex-1 resize-none rounded-md border bg-muted/40 p-3 font-mono text-xs leading-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-invalid={!validation.ok}
          />
        </div>
        <div className="flex items-start gap-3">
          <div className="min-h-10 min-w-0 flex-1 text-sm" role="status" data-testid="playbook-validation">
            {validation.ok ? (
              <p className="text-success">{validation.definition.steps.length === 1 ? t('editor.validOne') : t('editor.validMany', { n: validation.definition.steps.length })}</p>
            ) : (
              <ul className="grid gap-0.5 text-destructive">
                {validation.errors.slice(0, 6).map((e) => (
                  <li key={e} className="break-words">
                    {e}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button onClick={() => void save()} disabled={!validation.ok || !dirty || saving}>
            {playbook ? t('editor.saveVersion') : t('editor.create')}
          </Button>
        </div>
      </section>
      <section className="min-h-0 overflow-y-auto bg-muted/40 p-4" aria-label={t('editor.preview')}>
        <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t('editor.preview')}</p>
        <div className="rounded-lg border bg-card p-4">
          {validation.ok ? (
            <PlaybookRunner
              definition={validation.definition}
              answers={answers}
              onChange={(id, v) =>
                setAnswers((prev) => {
                  const next = Object.fromEntries(Object.entries(prev).filter(([k]) => k !== id));
                  if (v !== undefined) next[id] = v;
                  return next;
                })
              }
              ctx={{ lead: { name: 'Muster Küchen GmbH', owner: 'Herr Muster' }, me }}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t('editor.previewHint')}</p>
          )}
        </div>
      </section>
    </div>
  );
}
