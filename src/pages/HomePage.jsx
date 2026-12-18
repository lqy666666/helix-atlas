import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import dnaVideo from '../assets/videos/home-dna.mp4';

export default function HomePage({ onNavigate }) {
  const video = useRef(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => { if (query.matches) video.current?.pause(); else video.current?.play().catch(() => {}); };
    apply(); query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return (
    <main className="entry-page">
      <video ref={video} className="entry-video" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} muted loop playsInline preload="metadata" aria-hidden="true">
        <source src={dnaVideo} type="video/mp4" />
      </video>
      <button className="entry-button" type="button" onClick={() => onNavigate('/lab')}>
        进入序列实验室 <ArrowRight size={20} aria-hidden="true" />
      </button>
      <button className="video-control" onClick={() => playing ? video.current.pause() : video.current.play().catch(() => {})}>{playing ? '暂停背景动画' : '播放背景动画'}</button>
    </main>
  );
}
