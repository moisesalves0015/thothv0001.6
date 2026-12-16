import React, { useEffect, useRef } from 'react';

interface LoopingVideoProps extends Omit<React.VideoHTMLAttributes<HTMLVideoElement>, 'controls'> {
  src: string;
}

/**
 * Vídeo silencioso em loop contínuo blindado contra pausas inesperadas
 * em Safari/iOS, PWA, troca de aba e retorno do segundo plano.
 */
const LoopingVideo: React.FC<LoopingVideoProps> = ({ src, className, style, ...rest }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Garante atributos imperativos exigidos por iOS/Safari e PWAs
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');

    let isUnmounted = false;

    const safePlay = () => {
      if (isUnmounted || !video) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      video.muted = true;
      const promise = video.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          // Aguarda próximo gesto do usuário caso o navegador bloqueie autoplay inicial
        });
      }
    };

    const handleEnded = () => {
      if (isUnmounted) return;
      try {
        video.currentTime = 0;
      } catch {
        // Ignora caso o stream ainda não permita seek
      }
      safePlay();
    };

    const handlePause = () => {
      if (isUnmounted) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (video.ended) {
        handleEnded();
        return;
      }
      // Retoma automaticamente se o navegador pausar sozinho
      window.setTimeout(() => {
        if (!isUnmounted && video.paused) {
          safePlay();
        }
      }, 80);
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && !document.hidden && video.paused) {
        safePlay();
      }
    };

    const handleUserGesture = () => {
      if (video.paused) {
        safePlay();
      }
    };

    video.addEventListener('loadedmetadata', safePlay);
    video.addEventListener('canplay', safePlay);
    video.addEventListener('ended', handleEnded);
    video.addEventListener('pause', handlePause);
    video.addEventListener('stalled', safePlay);

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('pageshow', handleVisibilityOrFocus);
    window.addEventListener('touchstart', handleUserGesture, { passive: true });
    window.addEventListener('pointerdown', handleUserGesture, { passive: true });

    safePlay();

    return () => {
      isUnmounted = true;
      video.removeEventListener('loadedmetadata', safePlay);
      video.removeEventListener('canplay', safePlay);
      video.removeEventListener('ended', handleEnded);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('stalled', safePlay);

      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pageshow', handleVisibilityOrFocus);
      window.removeEventListener('touchstart', handleUserGesture);
      window.removeEventListener('pointerdown', handleUserGesture);
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      src={src}
      autoPlay
      loop
      muted
      playsInline
      controls={false}
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      className={className}
      style={style}
      {...rest}
    />
  );
};

export default LoopingVideo;
