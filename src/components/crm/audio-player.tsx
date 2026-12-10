'use client';
import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';

const SPEEDS = [1, 1.5, 2] as const;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Slim player matching the UI: play/pause, seekable progress, time, speed. Duration comes from the DB, so nothing shifts on load. */
export function AudioPlayer({ src, seconds, label }: { src: string; seconds: number | null; label: string }) {
  const { t, n } = useI18n();
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(seconds ?? 0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) void a.play();
    else a.pause();
  };
  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;
    setSpeed(next);
    if (ref.current) ref.current.playbackRate = next;
  };

  return (
    <div className="flex h-9 w-full max-w-xl items-center gap-2 rounded-md border bg-background pr-1 pl-1" role="group" aria-label={label}>
      <audio
        ref={ref}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
      />
      <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label={playing ? t('audio.pause') : t('audio.play')}>
        {playing ? <Pause /> : <Play />}
      </Button>
      <input
        type="range"
        min={0}
        max={Math.max(duration, 1)}
        step={0.1}
        value={time}
        onChange={(e) => {
          const t = Number(e.target.value);
          setTime(t);
          if (ref.current) ref.current.currentTime = t;
        }}
        className="h-1 min-w-0 flex-1 cursor-pointer accent-primary"
        aria-label={t('audio.position')}
      />
      <span className="w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
        {clock(time)} / {clock(duration)}
      </span>
      <Button variant="ghost" size="xs" className="w-11 shrink-0 tabular-nums" onClick={cycleSpeed} aria-label={t('audio.speed')}>
        {n(speed)}×
      </Button>
    </div>
  );
}
