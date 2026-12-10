'use client';
import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Lead } from '@/lib/api';
import { api } from '@/lib/client';
import { APPOINTMENT_KINDS, type AppointmentKind } from '@/lib/domain';
import type { ZoneMode } from '@/lib/time';
import { cn } from '@/lib/utils';
import { DateTimePicker } from './datetime-picker';

export function AppointmentDialog({ lead, zone, onCreated }: { lead: Lead; zone: ZoneMode; onCreated: (lead: Lead) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AppointmentKind>('setting');
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const create = async () => {
    if (!startsAt) return;
    setSaving(true);
    try {
      const res = await api.addAppointment(lead.id, { kind, startsAt, note: note.trim() || null });
      toast.success(t('appt.created', { kind: t(`appointmentKind.${kind}`) }));
      onCreated(res.lead);
      setOpen(false);
      setStartsAt(null);
      setNote('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('appt.failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <CalendarPlus />
          {t('appt.button')}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('appt.title')}</DialogTitle>
          <DialogDescription>{lead.name}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label className="text-xs text-muted-foreground">{t('appt.kind')}</Label>
            <div className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1" role="radiogroup" aria-label={t('appt.kindLabel')}>
              {APPOINTMENT_KINDS.map((k) => (
                <button
                  key={k}
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    'h-8 rounded text-xs font-medium text-muted-foreground hover:text-foreground',
                    kind === k && 'bg-background text-foreground shadow-sm',
                  )}
                >
                  {t(`appointmentKind.${k}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="appt-at" className="text-xs text-muted-foreground">
              {t('appt.at')}
            </Label>
            <DateTimePicker id="appt-at" value={startsAt} onChange={setStartsAt} zone={zone} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="appt-note" className="text-xs text-muted-foreground">
              {t('appt.note')}
            </Label>
            <Textarea id="appt-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t('appt.cancel')}
          </Button>
          <Button onClick={() => void create()} disabled={!startsAt || saving}>
            {t('appt.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
