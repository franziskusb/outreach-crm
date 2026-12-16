// Call playbooks: a JSON document the user can edit at any time, validated with zod.
import { z } from 'zod';

export const PLAYBOOK_PURPOSES = ['gatekeeper', 'opening', 'setting', 'closing', 'other'] as const;
export type PlaybookPurpose = (typeof PLAYBOOK_PURPOSES)[number];

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, 'nur a-z, 0-9, - und _');

export const playbookNodeSchema = z.discriminatedUnion('type', [
  /** Script text to read; supports {{lead.owner}}, {{lead.name}}, {{me.name}}. */
  z.object({ type: z.literal('say'), id, text: z.string().min(1) }),
  z.object({ type: z.literal('check'), id, label: z.string().min(1), help: z.string().optional(), withNote: z.boolean().optional() }),
  z.object({
    type: z.literal('choice'),
    id,
    label: z.string().min(1),
    options: z.array(z.object({ value: id, label: z.string().min(1), goto: id.optional() })).min(2),
  }),
  z.object({ type: z.literal('text'), id, label: z.string().min(1), placeholder: z.string().optional(), multiline: z.boolean().optional() }),
  z.object({ type: z.literal('number'), id, label: z.string().min(1), unit: z.string().optional() }),
  z.object({ type: z.literal('objection'), id, title: z.string().min(1), response: z.string().min(1) }),
]);
export type PlaybookNode = z.infer<typeof playbookNodeSchema>;
export type PlaybookNodeType = PlaybookNode['type'];

export const playbookStepSchema = z.object({
  id,
  title: z.string().min(1),
  nodes: z.array(playbookNodeSchema),
  /** Default next step; choices can branch elsewhere. */
  next: id.optional(),
});
export type PlaybookStep = z.infer<typeof playbookStepSchema>;

export const playbookDefinitionSchema = z
  .object({ steps: z.array(playbookStepSchema).min(1) })
  .superRefine((def, ctx) => {
    const stepIds = new Set<string>();
    const nodeIds = new Set<string>();
    def.steps.forEach((step, si) => {
      if (stepIds.has(step.id)) ctx.addIssue({ code: 'custom', path: ['steps', si, 'id'], message: `Schritt-ID "${step.id}" doppelt` });
      stepIds.add(step.id);
      step.nodes.forEach((node, ni) => {
        if (nodeIds.has(node.id)) ctx.addIssue({ code: 'custom', path: ['steps', si, 'nodes', ni, 'id'], message: `Feld-ID "${node.id}" doppelt` });
        nodeIds.add(node.id);
      });
    });
    def.steps.forEach((step, si) => {
      if (step.next && !stepIds.has(step.next)) {
        ctx.addIssue({ code: 'custom', path: ['steps', si, 'next'], message: `Schritt "${step.next}" gibt es nicht` });
      }
      step.nodes.forEach((node, ni) => {
        if (node.type !== 'choice') return;
        node.options.forEach((opt, oi) => {
          if (opt.goto && !stepIds.has(opt.goto)) {
            ctx.addIssue({
              code: 'custom',
              path: ['steps', si, 'nodes', ni, 'options', oi, 'goto'],
              message: `Schritt "${opt.goto}" gibt es nicht`,
            });
          }
        });
      });
    });
  });
export type PlaybookDefinition = z.infer<typeof playbookDefinitionSchema>;

export const checkAnswerSchema = z.object({ checked: z.boolean(), note: z.string() });
export const answerValueSchema = z.union([z.boolean(), z.number(), z.string(), checkAnswerSchema]);
export type AnswerValue = z.infer<typeof answerValueSchema>;
export const answersSchema = z.record(id, answerValueSchema);
export type Answers = z.infer<typeof answersSchema>;

export type PlaceholderContext = { lead: { name: string; owner: string | null }; me: { name: string } };

export function renderScript(text: string, ctx: PlaceholderContext): string {
  return text.replace(/\{\{\s*(lead\.name|lead\.owner|me\.name)\s*\}\}/g, (_, key: string) => {
    if (key === 'lead.name') return ctx.lead.name;
    if (key === 'lead.owner') return ctx.lead.owner ?? 'Inhaber';
    return ctx.me.name;
  });
}

export type ScriptSegment = { text: string; strong?: true };

/** Like renderScript, but marks the owner's surname so the caller says "Herr Becker", not the first name. */
export function scriptSegments(text: string, ctx: PlaceholderContext): ScriptSegment[] {
  const out: ScriptSegment[] = [];
  const push = (seg: ScriptSegment) => {
    if (seg.text) out.push(seg);
  };
  const re = /\{\{\s*lead\.owner\s*\}\}/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    push({ text: renderScript(text.slice(last, m.index), ctx) });
    const owner = ctx.lead.owner?.trim();
    const split = owner ? owner.lastIndexOf(' ') : -1;
    if (owner && split > 0) {
      push({ text: owner.slice(0, split + 1) });
      push({ text: owner.slice(split + 1), strong: true });
    } else {
      push({ text: owner || 'Inhaber', ...(owner ? { strong: true as const } : {}) });
    }
    last = m.index + m[0].length;
  }
  push({ text: renderScript(text.slice(last), ctx) });
  return out;
}

function isAnswered(value: AnswerValue | undefined): value is AnswerValue {
  if (value === undefined || value === '' || value === false) return false;
  if (typeof value === 'object') return value.checked || value.note.trim() !== '';
  return true;
}

/** A scalar answer as text; a check object (never expected here) falls back to its note. */
function answerText(value: AnswerValue | undefined): string {
  return typeof value === 'object' ? value.note : String(value);
}

/** Only answered fields, labelled, in definition order; for the timeline. */
export function summarizeAnswers(def: PlaybookDefinition, answers: Answers): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  for (const step of def.steps) {
    for (const node of step.nodes) {
      const value = answers[node.id];
      if (!isAnswered(value)) continue;
      switch (node.type) {
        case 'check': {
          const note = typeof value === 'object' ? value.note.trim() : '';
          const checked = value === true || (typeof value === 'object' && value.checked);
          out.push({ label: node.label, value: [checked ? 'ja' : 'nein', note].filter(Boolean).join(', ') });
          break;
        }
        case 'choice':
          out.push({ label: node.label, value: node.options.find((o) => o.value === value)?.label ?? answerText(value) });
          break;
        case 'text':
        case 'number':
          out.push({ label: node.label, value: `${answerText(value)}${node.type === 'number' && node.unit ? ` ${node.unit}` : ''}` });
          break;
        case 'objection':
          out.push({ label: `Einwand: ${node.title}`, value: 'behandelt' });
          break;
        case 'say':
          break;
      }
    }
  }
  return out;
}

/** Steps on the path chosen so far: follow choice gotos, else `next`, else the following step. */
export function activePath(def: PlaybookDefinition, answers: Answers): string[] {
  const byId = new Map(def.steps.map((s, i) => [s.id, i]));
  const path: string[] = [];
  let index: number | undefined = 0;
  while (index !== undefined && !path.includes(def.steps[index]?.id ?? '')) {
    const step: PlaybookStep | undefined = def.steps[index];
    if (!step) break;
    path.push(step.id);
    let target: string | undefined;
    for (const node of step.nodes) {
      if (node.type !== 'choice') continue;
      const picked = node.options.find((o) => o.value === answers[node.id]);
      if (picked?.goto) target = picked.goto;
    }
    target ??= step.next;
    index = target ? byId.get(target) : index + 1 < def.steps.length ? index + 1 : undefined;
  }
  return path;
}
