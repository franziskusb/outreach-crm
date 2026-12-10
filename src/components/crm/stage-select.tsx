'use client';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useI18n } from '@/components/i18n/i18n-provider';
import { isStage, OPENING_STAGES, SALES_STAGES, type Stage } from '@/lib/domain';

export function StageSelect({ value, onChange, id }: { value: Stage; onChange: (s: Stage) => void; id?: string }) {
  const { t } = useI18n();
  return (
    <Select value={value} onValueChange={(v) => isStage(v) && onChange(v)}>
      <SelectTrigger id={id} className="w-full" aria-label={t('result.stage')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-96">
        {(
          [
            ['stageGroup.opening', OPENING_STAGES],
            ['stageGroup.sales', SALES_STAGES],
          ] as const
        ).map(([label, stages], i) => (
          <SelectGroup key={label}>
            {i > 0 && <SelectSeparator />}
            <SelectLabel>{t(label)}</SelectLabel>
            {stages.map((s) => (
              <SelectItem key={s} value={s} description={t(`stage.${s}.help`)}>
                {t(`stage.${s}`)}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
