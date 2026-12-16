'use client';
import { ChevronLeft, ChevronRight, MessageSquareQuote, ShieldQuestion } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  activePath,
  scriptSegments,
  type AnswerValue,
  type Answers,
  type PlaceholderContext,
  type PlaybookDefinition,
  type PlaybookNode,
} from '@/lib/playbook';
import { cn } from '@/lib/utils';

type Props = {
  definition: PlaybookDefinition;
  answers: Answers;
  onChange: (id: string, value: AnswerValue | undefined) => void;
  ctx: PlaceholderContext;
};

/** Step navigation plus the fields of the current step. Every field is optional; steps can be visited in any order. */
export function PlaybookRunner({ definition, answers, onChange, ctx }: Props) {
  const { t } = useI18n();
  const [current, setCurrent] = useState(definition.steps[0]?.id ?? '');
  const path = activePath(definition, answers);
  const step = definition.steps.find((s) => s.id === current) ?? definition.steps[0];
  if (!step) return null;
  const pos = path.indexOf(step.id);
  const nextId = pos >= 0 ? path[pos + 1] : undefined;
  const prevId = pos > 0 ? path[pos - 1] : undefined;
  const titleOf = (id: string) => definition.steps.find((s) => s.id === id)?.title ?? id;

  return (
    <div className="grid gap-4" data-testid="playbook-runner">
      <nav className="flex flex-wrap gap-1" aria-label={t('playbook.steps')}>
        {definition.steps.map((s, i) => {
          const onPath = path.includes(s.id);
          return (
            <button
              key={s.id}
              onClick={() => setCurrent(s.id)}
              aria-current={s.id === step.id ? 'step' : undefined}
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs whitespace-nowrap transition-colors',
                s.id === step.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : onPath
                    ? 'border-primary/30 bg-accent text-foreground hover:border-primary/60'
                    : 'border-dashed text-muted-foreground hover:bg-muted',
              )}
            >
              <span className="tabular-nums opacity-70">{i + 1}</span>
              {s.title}
            </button>
          );
        })}
      </nav>
      <div className="grid gap-3">
        <h3 className="text-sm font-semibold">{step.title}</h3>
        {step.nodes.map((node) => (
          <NodeField key={node.id} node={node} value={answers[node.id]} onChange={onChange} ctx={ctx} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-3">
        <Button variant="ghost" size="sm" disabled={!prevId} onClick={() => prevId && setCurrent(prevId)}>
          <ChevronLeft />
          {t('playbook.back')}
        </Button>
        {nextId && (
          <Button variant="secondary" size="sm" onClick={() => setCurrent(nextId)}>
            {titleOf(nextId)}
            <ChevronRight />
          </Button>
        )}
      </div>
    </div>
  );
}

function NodeField({
  node,
  value,
  onChange,
  ctx,
}: {
  node: PlaybookNode;
  value: AnswerValue | undefined;
  onChange: Props['onChange'];
  ctx: PlaceholderContext;
}) {
  const { t } = useI18n();
  switch (node.type) {
    case 'say':
      return (
        <blockquote className="flex gap-2 rounded-md border-l-2 border-primary bg-accent/60 px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap">
          <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span>
            <Script text={node.text} ctx={ctx} />
          </span>
        </blockquote>
      );
    case 'check': {
      const checked = value === true || (typeof value === 'object' && value.checked);
      const note = typeof value === 'object' ? value.note : '';
      const set = (c: boolean, n: string) => onChange(node.id, node.withNote ? { checked: c, note: n } : c || undefined);
      return (
        <div className="grid gap-1.5 rounded-md border p-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox checked={checked} onCheckedChange={(v) => set(v === true, note)} className="mt-0.5" />
            <span>
              <span className="font-medium">{node.label}</span>
              {node.help && <span className="block text-xs text-muted-foreground">{node.help}</span>}
            </span>
          </label>
          {node.withNote && (
            <Input value={note} onChange={(e) => set(checked, e.target.value)} placeholder={t('playbook.note')} className="h-8 text-sm" aria-label={t('playbook.noteFor', { label: node.label })} />
          )}
        </div>
      );
    }
    case 'choice':
      return (
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">{node.label}</legend>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={node.label}>
            {node.options.map((o) => (
              <button
                key={o.value}
                role="radio"
                aria-checked={value === o.value}
                onClick={() => onChange(node.id, value === o.value ? undefined : o.value)}
                className={cn(
                  'min-h-8 cursor-pointer rounded-md border px-3 py-1.5 text-left text-sm leading-snug transition-colors',
                  value === o.value ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
      );
    case 'text': {
      const v = typeof value === 'string' ? value : '';
      const props = { value: v, placeholder: node.placeholder, 'aria-label': node.label, onChange: (e: { target: { value: string } }) => onChange(node.id, e.target.value || undefined) };
      return (
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">{node.label}</span>
          {node.multiline ? <Textarea rows={3} {...props} /> : <Input {...props} />}
        </label>
      );
    }
    case 'number':
      return (
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">{node.label}</span>
          <span className="flex items-center gap-2">
            <Input
              type="number"
              inputMode="decimal"
              className="w-40 tabular-nums"
              value={typeof value === 'number' ? value : ''}
              onChange={(e) => onChange(node.id, e.target.value === '' ? undefined : Number(e.target.value))}
              aria-label={node.label}
            />
            {node.unit && <span className="text-muted-foreground">{node.unit}</span>}
          </span>
        </label>
      );
    case 'objection':
      return (
        <details className="group rounded-md border">
          <summary className="flex h-10 list-none items-center gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <ShieldQuestion className="size-4 text-warning" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{node.title}</span>
            {value === true && <span className="text-xs font-normal text-success">{t('playbook.handled')}</span>}
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
          </summary>
          <div className="grid gap-2 border-t px-3 py-2">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              <Script text={node.response} ctx={ctx} />
            </p>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox checked={value === true} onCheckedChange={(v) => onChange(node.id, v === true || undefined)} />
              {t('playbook.objectionHandled')}
            </label>
          </div>
        </details>
      );
  }
}

function Script({ text, ctx }: { text: string; ctx: PlaceholderContext }) {
  return scriptSegments(text, ctx).map((seg, i) =>
    seg.strong ? (
      <strong key={i} className="font-semibold text-foreground underline decoration-primary/60 underline-offset-2">
        {seg.text}
      </strong>
    ) : (
      <span key={i}>{seg.text}</span>
    ),
  );
}
