'use client';
import { CalendarClock, X } from 'lucide-react';
import { useState } from 'react';
import { de as dayPickerDe, enGB as dayPickerEn } from 'react-day-picker/locale';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatDateTime, utcToWallTime, wallTimeToUtc, zoneFor, zoneLabel, type ZoneMode } from '@/lib/time';
import { cn } from '@/lib/utils';

type Props = {
  value: string | null;
  onChange: (iso: string | null) => void;
  zone: ZoneMode;
  placeholder?: string;
  invalid?: boolean;
  id?: string;
};

/** Date and time in the chosen display zone; emits UTC ISO. */
export function DateTimePicker({ value, onChange, zone, placeholder, invalid, id }: Props) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const tz = zoneFor(zone);
  const wall = value ? utcToWallTime(value, tz) : null;
  const [day, setDay] = useState<Date | undefined>(undefined);
  const [time, setTime] = useState('09:00');

  const onOpenChange = (next: boolean) => {
    if (next) {
      const [d, t] = (wall ?? '').split('T');
      setDay(d ? new Date(`${d}T12:00:00`) : undefined);
      setTime(t ?? '09:00');
    }
    setOpen(next);
  };
  const apply = () => {
    if (!day) return;
    const p = (n: number) => String(n).padStart(2, '0');
    const iso = wallTimeToUtc(`${day.getFullYear()}-${p(day.getMonth() + 1)}-${p(day.getDate())}T${time}`, tz);
    onChange(iso);
    setOpen(false);
  };

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            variant="outline"
            aria-invalid={invalid}
            className={cn('h-9 min-w-0 flex-1 justify-start truncate font-normal tabular-nums', !value && 'text-muted-foreground')}
          >
            <CalendarClock className="text-muted-foreground" />
            {value ? `${formatDateTime(value, zone)} ${zoneLabel(zone)}` : (placeholder ?? t('date.pick'))}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={day} onSelect={setDay} weekStartsOn={1} locale={lang === 'de' ? dayPickerDe : dayPickerEn} autoFocus />
          <div className="flex items-center gap-2 border-t p-3">
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-8 w-28 tabular-nums"
              aria-label={t('date.time')}
            />
            <span className="text-xs text-muted-foreground">{zoneLabel(zone)}</span>
            <Button size="sm" className="ml-auto" onClick={apply} disabled={!day}>
              {t('date.apply')}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {value && (
        <Button variant="ghost" size="icon-sm" aria-label={t('date.clear')} onClick={() => onChange(null)}>
          <X />
        </Button>
      )}
    </div>
  );
}
