'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PatientUiStrings, SupportedLanguage } from '@/constants/languages';
import { formatAudioTime } from '@/utils/format';

interface MedicineAudioPlayerProps {
  src: string;
  language: SupportedLanguage;
  languageName: string;
  strings: PatientUiStrings;
  onRetryAvailability?: () => void;
}

export function MedicineAudioPlayer({
  src,
  language,
  languageName,
  strings,
  onRetryAvailability,
}: MedicineAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);

  // Stop playback and reset position immediately on language/src switch or unmount
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
    };
  }, [src, language]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    try {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        setHasError(false);
        await audio.play();
        setIsPlaying(true);
      }
    } catch {
      setIsPlaying(false);
      setHasError(true);
    }
  };

  const handleReplay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
  };

  const handleRetryPlayback = () => {
    setHasError(false);
    const audio = audioRef.current;
    if (audio) {
      audio.load();
    }
    onRetryAvailability?.();
  };

  const handleToggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setIsMuted(audio.muted);
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  return (
    <section
      aria-label={strings.audioHeading}
      data-testid="medicine-audio-player"
      data-language={language}
      className="rounded-2xl border border-brand-turquoise/35 bg-card p-4 shadow-[var(--shadow-clinical)] sm:p-5"
    >
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        data-testid="medicine-audio-element"
        data-language={language}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime || 0);
        }}
        onPause={() => {
          setIsPlaying(false);
        }}
        onPlay={() => {
          setIsPlaying(true);
        }}
        onEnded={() => {
          setIsPlaying(false);
        }}
        onError={() => {
          setIsPlaying(false);
          setHasError(true);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-[var(--font-display)] text-sm font-semibold text-foreground">
            <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-brand-turquoise-strong">
              <Volume2 className="size-4" aria-hidden="true" />
            </span>
            <span>{strings.audioHeading}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {strings.audioSubtitle} ({languageName})
          </p>
        </div>

        {!hasError && (
          <Button
            type="button"
            variant="teal"
            size="default"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? strings.pauseAudio : strings.playAudio}
            className="min-h-10 rounded-full px-5 font-semibold"
          >
            {isPlaying ? (
              <>
                <Pause className="size-4" aria-hidden="true" />
                <span>{strings.pauseAudio}</span>
              </>
            ) : (
              <>
                <Play className="size-4" aria-hidden="true" />
                <span>{strings.playAudio}</span>
              </>
            )}
          </Button>
        )}
      </div>

      {hasError ? (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
            <span>{strings.audioLoadError}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetryPlayback}
            className="self-start sm:self-auto"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{strings.retry}</span>
          </Button>
        </div>
      ) : (
        <div dir="ltr" className="mt-4 flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={handleReplay}
            aria-label={strings.replayAudio}
            className="shrink-0 rounded-full"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </Button>

          <div className="flex flex-1 flex-col gap-1">
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.5}
              value={duration > 0 ? Math.min(currentTime, duration) : 0}
              onChange={(event) => handleSeek(Number(event.target.value))}
              aria-label={strings.audioProgressAria}
              className="h-2 w-full cursor-pointer accent-[#08B3AB]"
            />
            <div className="flex items-center justify-between font-[var(--font-mono)] text-[11px] text-muted-foreground">
              <span>{formatAudioTime(currentTime)}</span>
              <span>{formatAudioTime(duration)}</span>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleToggleMute}
            aria-label={isMuted ? strings.unmuteAudio : strings.muteAudio}
            className="shrink-0"
          >
            {isMuted ? (
              <VolumeX className="size-4" aria-hidden="true" />
            ) : (
              <Volume2 className="size-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      )}
    </section>
  );
}
