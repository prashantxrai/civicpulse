'use client';

import { useEffect, useRef, useState } from 'react';

export interface HeroScenePreset {
  id: 'earth' | 'skyline' | 'mesh';
  code: string;
  label: string;
  videoUrl: string;
}

export const HERO_SCENES: HeroScenePreset[] = [
  {
    id: 'earth',
    code: '01',
    label: 'Orbital Grid',
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260613_180732_a54afbf6-b30d-470e-861f-669871f09f67.mp4',
  },
  {
    id: 'skyline',
    code: '02',
    label: 'Urban Aerial',
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260624_210218_173f8eba-17ff-4e27-972b-d128af25bf49.mp4',
  },
  {
    id: 'mesh',
    code: '03',
    label: 'Spatial Wave',
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260702_135039_b04d00db-6ee2-4e2a-a7f5-b2dfd3d24fd2.mp4',
  },
];

export function HeroMediaStage({
  activeScene,
  heroBgRef,
}: {
  activeScene: HeroScenePreset;
  heroBgRef: React.RefObject<HTMLImageElement | null>;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    video.muted = true;
    video.playsInline = true;

    let rafId = 0;
    let gapTimer: ReturnType<typeof setTimeout> | null = null;
    let fadingOut = false;

    const fadeTo = (target: number, ms = 520) => {
      cancelAnimationFrame(rafId);
      const from = parseFloat(video.style.opacity || '0') || 0;
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min((now - t0) / ms, 1);
        video.style.opacity = String(from + (target - from) * p);
        if (p < 1) rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    if (reduceMotion) {
      video.pause();
      video.style.opacity = '0';
      return;
    }

    setVideoReady(false);
    video.style.opacity = '0';
    video.src = activeScene.videoUrl;
    video.load();

    const startPlayback = () => {
      fadingOut = false;
      setVideoReady(true);
      video.play().catch(() => {});
      fadeTo(0.76, 680);
    };

    const onTimeUpdate = () => {
      if (!Number.isFinite(video.duration)) return;
      const left = video.duration - video.currentTime;
      if (!fadingOut && left > 0 && left <= 0.55) {
        fadingOut = true;
        fadeTo(0, 500);
      }
    };

    const onEnded = () => {
      cancelAnimationFrame(rafId);
      video.style.opacity = '0';
      gapTimer = setTimeout(() => {
        video.currentTime = 0;
        startPlayback();
      }, 90);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(video);

    video.addEventListener('loadeddata', startPlayback);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    if (video.readyState >= 2) startPlayback();

    return () => {
      cancelAnimationFrame(rafId);
      if (gapTimer) clearTimeout(gapTimer);
      observer.disconnect();
      video.removeEventListener('loadeddata', startPlayback);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
    };
  }, [activeScene.videoUrl]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#050811]">
      {/* High-res Bengaluru aerial drone fallback poster prevents any blank flash */}
      <img
        ref={heroBgRef}
        src="/images/bengaluru-hero.jpg"
        alt="Aerial skyline view at blue hour"
        className={`h-full w-full scale-[1.03] object-cover object-center transition-opacity duration-1000 will-change-transform ${
          videoReady ? 'opacity-40' : 'opacity-100'
        }`}
      />

      {/* Seamless Motion Video Plane */}
      <video
        ref={videoRef}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full scale-[1.05] object-cover object-center mix-blend-screen"
        style={{ opacity: 0 }}
      />

      {/* Eased multi-stop scrim protecting editorial contrast & melting cleanly into #060912 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(5,8,17,0.48) 0%, rgba(5,8,17,0.22) 34%, rgba(5,8,17,0.48) 68%, rgba(6,9,18,0.88) 88%, #060912 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(62% 72% at 18% 46%, rgba(5,8,17,0.68) 0%, transparent 74%)',
        }}
      />
    </div>
  );
}
