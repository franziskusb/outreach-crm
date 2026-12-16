'use client';
import { ExternalLink, Globe, Monitor, PanelRightClose, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { FrameCheckResponse } from '@/lib/api';
import { api } from '@/lib/client';
import { keepFrame, type CachedFrame } from '@/lib/frame-cache';
import { cn } from '@/lib/utils';

const FRAME = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } } as const;
type Mode = keyof typeof FRAME;
const MAX_FRAMES = 12;
/** Skips pages that are only clicked past. */
const LOAD_DELAY_MS = 300;

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Visited pages stay mounted, so switching between leads does not load them again. */
function useFrames(url: string | null) {
  const { t } = useI18n();
  const failed = t('preview.checkFailed');
  const [frames, setFrames] = useState<CachedFrame<FrameCheckResponse>[]>([]);
  const known = frames.find((f) => f.url === url)?.check ?? null;
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const keep = (check: FrameCheckResponse) => alive && setFrames((prev) => keepFrame(prev, url, check, MAX_FRAMES));
    const timer = setTimeout(() => {
      if (known) return void keep(known);
      api
        .frameCheck(url)
        .then(keep)
        .catch(() => keep({ allowed: false, url, reason: failed }));
    }, LOAD_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [url, known, failed]);
  return { frames, check: known };
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function WebsitePreview({ url, onCollapse }: { url: string | null; onCollapse?: () => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('desktop');
  const [ref, box] = useSize<HTMLDivElement>();
  const { frames, check } = useFrames(url);
  const frame = FRAME[mode];
  const scale = box.width ? Math.min(1, (box.width - 24) / frame.width) : 0;
  const height = mode === 'mobile' ? Math.min(frame.height, (box.height - 24) / Math.max(scale, 0.01)) : (box.height - 24) / Math.max(scale, 0.01);
  const host = url ? hostOf(url) : '';

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="preview">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <Globe className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{host || t('detail.website')}</span>
        <Tabs value={mode} onValueChange={(v) => setMode(v === 'mobile' ? 'mobile' : 'desktop')}>
          <TabsList className="h-8">
            <TabsTrigger value="desktop" className="px-2" aria-label={t('preview.desktop')}>
              <Monitor />
            </TabsTrigger>
            <TabsTrigger value="mobile" className="px-2" aria-label={t('preview.mobile')}>
              <Smartphone />
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {url && (
          <Button variant="ghost" size="icon-sm" asChild aria-label={t('preview.open')}>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink />
            </a>
          </Button>
        )}
        {onCollapse && (
          <Button variant="ghost" size="icon-sm" onClick={onCollapse} aria-label={t('preview.collapse')}>
            <PanelRightClose />
          </Button>
        )}
      </div>
      <div ref={ref} className="relative min-h-0 flex-1 overflow-hidden bg-muted">
        {!url && <Empty title={t('preview.noWebsite')} />}
        {url && !check && <Skeleton className="absolute inset-3 rounded-md" />}
        {url && check && !check.allowed && (
          <Empty title={t('preview.blocked')} text={check.reason ?? undefined}>
            <Button asChild size="sm" className="mt-4">
              <a href={check.url} target="_blank" rel="noreferrer">
                <ExternalLink />
                {t('preview.newTab')}
              </a>
            </Button>
          </Empty>
        )}
        {scale > 0 &&
          frames.map((f) =>
            f.check.allowed ? (
              <div key={f.url} className={cn('absolute inset-3 justify-center', f.url === url ? 'flex' : 'hidden')}>
                <div
                  className="overflow-hidden rounded-md border bg-white shadow-sm"
                  style={{ width: frame.width * scale, height: height * scale }}
                >
                  <iframe
                    src={f.check.url}
                    title={`Website ${hostOf(f.url)}`}
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    referrerPolicy="no-referrer"
                    style={{ width: frame.width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}
                    className="border-0"
                  />
                </div>
              </div>
            ) : null,
          )}
      </div>
    </div>
  );
}

function Empty({ title, text, children }: { title: string; text?: string | undefined; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
      <p className="text-sm font-medium">{title}</p>
      {text && <p className="mt-1 max-w-64 text-sm text-balance text-muted-foreground">{text}</p>}
      {children}
    </div>
  );
}
