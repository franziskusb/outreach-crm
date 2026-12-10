'use client';
import { ArrowLeft, Check, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { LanguageToggle } from '@/components/i18n/language-toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { api } from '@/lib/client';
import { isMessageKey, type MessageKey } from '@/lib/i18n';
import {
  LANGUAGE_SETTINGS,
  SETTING_KEYS,
  settingsSchema,
  type SettingKey,
  type Settings,
  type SettingsPatch,
  type SettingsResponse,
} from '@/lib/settings';
import { cn } from '@/lib/utils';

type TextKey = Exclude<SettingKey, 'language'>;
type Field = { key: TextKey; label: MessageKey; hint?: MessageKey; placeholder?: string; type?: string };

const GENERAL: Field[] = [
  { key: 'meName', label: 'settings.field.meName', hint: 'settings.field.meNameHint', placeholder: 'Max Mustermann' },
  { key: 'twilioIdentity', label: 'settings.field.twilioIdentity', hint: 'settings.field.twilioIdentityHint', placeholder: 'dialer' },
];
const TEST_LEAD: Field[] = [
  { key: 'testLeadName', label: 'settings.field.testLeadName' },
  { key: 'testLeadPhone', label: 'settings.field.testLeadPhone', placeholder: '+4915112345678', type: 'tel' },
  { key: 'testLeadDisplay', label: 'settings.field.testLeadDisplay', hint: 'settings.field.testLeadDisplayHint' },
];
const TRANSCRIPTION: Field[] = [{ key: 'transcribePython', label: 'settings.field.transcribePython', placeholder: 'python3' }];
const SHEET: Field[] = [
  { key: 'sheetId', label: 'settings.field.sheetId' },
  { key: 'sheetRange', label: 'settings.field.sheetRange', placeholder: 'Leads!A1:S5000' },
  { key: 'gogAccount', label: 'settings.field.gogAccount', type: 'email' },
];

/** Field error as an i18n key; the same schema validates on the server. */
function fieldError(key: SettingKey, value: unknown): MessageKey | null {
  const r = settingsSchema.shape[key].safeParse(value);
  if (r.success) return null;
  const msg = r.error.issues[0]?.message ?? '';
  return isMessageKey(msg) ? msg : 'settings.error.required';
}

export function SettingsPage() {
  const { t } = useI18n();
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.settings().then(
      (r) => {
        setData(r);
        setForm(r.settings);
      },
      () => setFailed(true),
    );
  }, []);

  const patch = useMemo<SettingsPatch>(() => {
    if (!data || !form) return {};
    return Object.fromEntries(SETTING_KEYS.filter((k) => form[k] !== data.settings[k]).map((k) => [k, form[k]]));
  }, [data, form]);
  const errors = useMemo(() => {
    const out: Partial<Record<SettingKey, MessageKey>> = {};
    for (const [k, v] of Object.entries(patch)) {
      const key = SETTING_KEYS.find((x) => x === k);
      const err = key ? fieldError(key, v) : null;
      if (key && err) out[key] = err;
    }
    return out;
  }, [patch]);
  const dirty = Object.keys(patch).length > 0;
  const valid = Object.keys(errors).length === 0;

  const save = async () => {
    if (!dirty || !valid) return;
    setSaving(true);
    try {
      const next = await api.saveSettings(patch);
      setData(next);
      setForm(next.settings);
      toast.success(t('settings.saved'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('settings.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const fields = (list: Field[]) =>
    form &&
    data &&
    list.map((f) => (
      <TextField
        key={f.key}
        field={f}
        value={form[f.key]}
        source={patch[f.key] === undefined ? data.sources[f.key] : null}
        error={errors[f.key] ?? null}
        onChange={(v) => setForm({ ...form, [f.key]: v })}
      />
    ));

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 bg-navy px-4 text-white">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-white/80 hover:bg-white/10 hover:text-white">
          <Link href="/">
            <ArrowLeft />
            {t('nav.back')}
          </Link>
        </Button>
        <h1 className="min-w-0 truncate text-sm font-semibold">{t('settings.title')}</h1>
        <LanguageToggle className="ml-auto" />
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-2xl gap-6 p-4 pb-28 md:p-8 md:pb-28" data-testid="settings">
          <p className="text-sm text-muted-foreground">{t('settings.intro')}</p>
          {failed && <p className="text-sm text-destructive">{t('settings.loadFailed')}</p>}
          {!form && !failed && <Skeleton className="h-96 w-full" />}
          {form && data && (
            <>
              <Section title={t('settings.general')}>
                {fields(GENERAL)}
                <div className="grid gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <Label htmlFor="setting-language">{t('settings.field.language')}</Label>
                    <SourceTag source={patch.language === undefined ? data.sources.language : null} />
                  </div>
                  <Select
                    value={form.language}
                    onValueChange={(v) => {
                      const lang = LANGUAGE_SETTINGS.find((l) => l === v);
                      if (lang) setForm({ ...form, language: lang });
                    }}
                  >
                    <SelectTrigger id="setting-language" className="w-full sm:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {LANGUAGE_SETTINGS.map((l) => (
                        <SelectItem key={l} value={l}>
                          {t(`lang.${l}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">{t('settings.field.languageHint')}</p>
                </div>
              </Section>
              <Section title={t('settings.testLead')} hint={t('settings.testLeadHint')}>
                {fields(TEST_LEAD)}
              </Section>
              <Section title={t('settings.transcription')}>{fields(TRANSCRIPTION)}</Section>
              <details className="group rounded-lg border bg-card" data-testid="sheet-settings">
                <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
                  {t('settings.sheet')}
                </summary>
                <div className="grid gap-4 border-t p-4">
                  <p className="text-sm text-muted-foreground">{t('settings.sheetHint')}</p>
                  {fields(SHEET)}
                </div>
              </details>
              <Section title={t('settings.twilio')} hint={t('settings.twilioHint')}>
                <dl className="grid gap-3 text-sm" data-testid="twilio-status">
                  <div className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">{t('settings.callerId')}</dt>
                    <dd className="tabular-nums">{data.twilio.callerId ?? <span className="text-muted-foreground">{t('settings.notSet')}</span>}</dd>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">{t('settings.envFiles')}</dt>
                    <dd className="grid gap-1">
                      {data.twilio.envFiles.map((f) => (
                        <Status key={f.path} ok={f.exists} label={f.path} state={t(f.exists ? 'settings.fileFound' : 'settings.fileMissing')} />
                      ))}
                    </dd>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">{t('settings.keys')}</dt>
                    <dd className="grid gap-1">
                      {data.twilio.keys.map((k) => (
                        <Status key={k.name} ok={k.present} label={k.name} state={t(k.present ? 'settings.keyPresent' : 'settings.keyMissing')} mono />
                      ))}
                    </dd>
                  </div>
                </dl>
              </Section>
            </>
          )}
        </div>
      </main>
      {form && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center justify-end gap-3 md:px-4">
            <span className="mr-auto text-sm text-muted-foreground">{dirty ? '' : t('settings.noChanges')}</span>
            <Button onClick={() => void save()} disabled={!dirty || !valid || saving} className="cursor-pointer" data-testid="settings-save">
              {saving ? t('settings.saving') : t('settings.save')}
            </Button>
          </div>
        </div>
      )}
      <Toaster position="top-center" />
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-lg border bg-card p-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function SourceTag({ source }: { source: SettingsResponse['sources'][SettingKey] | null }) {
  const { t } = useI18n();
  if (!source) return null;
  return <span className="shrink-0 text-xs text-muted-foreground">{t(`settings.source.${source}`)}</span>;
}

function TextField({
  field,
  value,
  source,
  error,
  onChange,
}: {
  field: Field;
  value: string;
  source: SettingsResponse['sources'][SettingKey] | null;
  error: MessageKey | null;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  const id = `setting-${field.key}`;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{t(field.label)}</Label>
        <SourceTag source={source} />
      </div>
      <Input
        id={id}
        type={field.type ?? 'text'}
        value={value}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        spellCheck={false}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {t(error)}
        </p>
      ) : (
        field.hint && <p className="text-xs text-muted-foreground">{t(field.hint)}</p>
      )}
    </div>
  );
}

function Status({ ok, label, state, mono }: { ok: boolean; label: string; state: string; mono?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {ok ? <Check className="size-4 shrink-0 text-success" aria-hidden /> : <X className="size-4 shrink-0 text-destructive" aria-hidden />}
      <span className={cn('min-w-0 truncate', mono && 'font-mono text-xs')} title={label}>
        {label}
      </span>
      <span className={cn('shrink-0 text-xs', ok ? 'text-muted-foreground' : 'text-destructive')}>{state}</span>
    </span>
  );
}
