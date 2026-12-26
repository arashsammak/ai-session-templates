import React from 'react';
import { AbsoluteFill, Audio, Easing, Freeze, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import story from '../data/story.json';
import labels from '../data/film-labels.json';

/** Shots rendered by blender/film.py, in order, with their length in frames. */
const SHOTS = { pile: 77, sort: 96, ask: 62, final: 60, gold: 96 } as const;
export const FILM_FPS = 24;
export const FILM_FRAMES = Object.values(SHOTS).reduce((a, b) => a + b, 0);
const START = Object.fromEntries(Object.keys(SHOTS).map((k, i) => [k, Object.values(SHOTS).slice(0, i).reduce((a, b) => a + b, 0)])) as Record<keyof typeof SHOTS, number>;
const font = 'Estedad, sans-serif', MINT = '#4ff0b8', AMBER = '#ffc24a';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const ease = (t: number, a: number, b: number) => interpolate(t, [a, b], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });

/** The largest size, up to `max`, at which the text stays on one line. */
const fit = (text: string, weight: number, max: number, width = 960) => {
  const c = document.createElement('canvas').getContext('2d'); if (!c) return max;
  c.font = `${weight} 100px Estedad`; return Math.min(max, (width / c.measureText(text).width) * 100);
};
/** Quiet first line, loud second line. */
const Headline: React.FC<{ lines: string[]; len: number; color?: string; size?: number; instant?: boolean; keep?: boolean }> = ({ lines, len, color = '#fff', size = 122, instant, keep }) => {
  const f = useCurrentFrame(), gone = keep ? 0 : ease(f, len - 6, len);
  return (
    <div dir="rtl" style={{ position: 'absolute', top: 210, left: 50, right: 50, textAlign: 'center', fontFamily: font, opacity: 1 - gone }}>
      {lines.map((line, i) => { const k = instant ? 1 : ease(f, 2 + i * 3, 12 + i * 3); return <div key={i} style={{ fontSize: fit(line, i ? 900 : 600, i ? size : size * 0.6), whiteSpace: 'nowrap', fontWeight: i ? 900 : 600, lineHeight: 1.35, color: i ? color : '#f1f4f2', opacity: k, transform: `translateY(${(1 - k) * 40}px)`, textShadow: '0 4px 40px rgba(5,14,12,.75), 0 1px 6px rgba(5,14,12,.5)' }}>{line}</div>; })}
    </div>
  );
};
const Bubble: React.FC<{ at: number; mine?: boolean; children: string }> = ({ at, mine, children }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), k = spring({ frame: f - at, fps, config: { damping: 15, stiffness: 170 } });
  if (f < at) return null;
  return <div dir="rtl" style={{ alignSelf: mine ? 'flex-end' : 'flex-start', padding: '24px 48px', borderRadius: 48, borderBottomRightRadius: mine ? 48 : 12, borderBottomLeftRadius: mine ? 12 : 48, background: mine ? MINT : '#fff', color: '#08110e', fontFamily: font, fontWeight: 750, fontSize: 60, opacity: Math.min(1, k), transform: `scale(${0.82 + 0.18 * k})`, transformOrigin: mine ? 'bottom left' : 'bottom right', boxShadow: '0 20px 60px rgba(0,0,0,.45)' }}>{children}</div>;
};
/** Names and totals sit on top of the columns; positions come from the Blender camera. */
const Totals: React.FC = () => {
  const f = useCurrentFrame(), { width, height } = useVideoConfig(), at = labels[Math.min(f, labels.length - 1)];
  return <>{story.categories.map((c, i) => { const k = ease(f, 20 + i * 2, 30 + i * 2); return (
    <div key={i} dir="rtl" style={{ position: 'absolute', left: at[i][0] * width, top: (1 - at[i][1]) * height, transform: `translate(-50%, calc(-100% + ${(1 - k) * 22}px))`, opacity: k, textAlign: 'center', fontFamily: font, whiteSpace: 'nowrap', color: '#fff', textShadow: '0 2px 18px rgba(5,14,12,.8)' }}><div style={{ fontSize: 60, fontWeight: 900, lineHeight: 1.1 }}>{c.amount}</div><div style={{ fontSize: 34, fontWeight: 600 }}>{c.name}</div></div>); })}</>;
};
const smooth = (f: number, a: number, b: number) =>
  interpolate(f, [a, b], [0, 1], { ...clamp, easing: Easing.inOut(Easing.sin) });
const scanY = (f: number) => 2150 - 2380 * smooth(f, -8, 7);

// Hold just the first/last video frames across a dissolve. Titles, collisions and
// audio stay on their original timeline, even when both plates are visible.
const Shot: React.FC<{ name: keyof typeof SHOTS; shade?: number; children?: React.ReactNode }> = ({ name, shade = 0.6, children }) => {
  const f = useCurrentFrame(), start = START[name], end = start + SHOTS[name];
  const before = {pile: 0, sort: 8, ask: 3, final: 3, gold: 0}[name];
  const after = {pile: 7, sort: 3, ask: 3, final: 0, gold: 0}[name];
  if (f < start - before || f >= end + after) return null;
  const scan = f - START.sort, push = f - START.ask, pull = f - START.final;
  const plate: React.CSSProperties = {};
  const camera: React.CSSProperties = {};
  let textOpacity = 1;
  if (name === 'pile') {
    const k = smooth(scan, -10, 6);
    camera.transform = `translateY(${5 * k}%) scale(${1 + .14 * k})`;
  } else if (name === 'sort') {
    if (scan < 7) plate.clipPath = `inset(${Math.max(0, scanY(scan))}px 0 0)`;
    // Track the pink column into the matching blurred column in the close-up.
    const k = smooth(push, -10, 3);
    camera.transformOrigin = '50% 97%';
    camera.transform = `scale(${1 + 1.36 * k})`;
    camera.filter = `blur(${k * 13}px)`;
    textOpacity = 1 - smooth(push, -9, -3);
  } else if (name === 'ask') {
    plate.opacity = smooth(push, -3, 3);
    const focus = 1 - smooth(push, -3, 6) + smooth(pull, -6, 3);
    camera.filter = `blur(${focus * 17}px)`;
    camera.transform = `scale(${1 + focus * .09})`;
    textOpacity = 1 - smooth(pull, -7, -1);
  } else if (name === 'final') {
    plate.opacity = smooth(pull, -3, 3);
    const k = 1 - smooth(pull, -3, 10);
    camera.transformOrigin = '50% 79%';
    camera.transform = `scale(${1 + 1.28 * k})`;
    camera.filter = `blur(${k * 12}px)`;
  }
  return (
    <AbsoluteFill style={plate}>
      <AbsoluteFill style={camera}>
        <Freeze frame={Math.max(start, Math.min(end - 1, f))} active={f < start || f >= end}>
          <Sequence from={start} durationInFrames={SHOTS[name]}>
            <OffthreadVideo muted src={staticFile(`film/${name}.mp4`)} style={{ width: '100%', height: '100%' }} />
          </Sequence>
        </Freeze>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(13,27,26,${shade}) 0%, rgba(13,27,26,${shade}) 23%, transparent 31%)` }} />
      <Sequence from={start} durationInFrames={SHOTS[name]} style={{opacity: textOpacity}}>
        {children}
      </Sequence>
    </AbsoluteFill>
  );
};

const Foreground: React.FC = () => {
  const f = useCurrentFrame(), scan = f - START.sort, coin = f - START.gold;
  if (scan >= -8 && scan <= 7) {
    const flare = 1 - Math.abs(scan / 8);
    return <AbsoluteFill style={{transform: `translateY(${scanY(scan)}px)`, mixBlendMode: 'screen'}}>
      <div style={{position: 'absolute', top: -110, width: '100%', height: 330,
        background: 'linear-gradient(transparent, #35ffc844 30%, #83ffdeaa 33%, #00efaa4d 39%, transparent)'}} />
      <div style={{height: 6, background: '#ecfff9', boxShadow: '0 0 18px 5px #5effc3, 0 0 90px 12px #00ffa6'}} />
      <div style={{position:'absolute', left: `${12 + 5 * scan}%`, top: -70, width: '72%', height: 145,
        opacity: flare, background: 'radial-gradient(ellipse, white, #88ffdb77 30%, transparent 70%)'}} />
    </AbsoluteFill>;
  }
  if (coin >= -7 && coin <= 7) {
    const n = String(coin + 8).padStart(4, '0');
    return <AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse, #ffae46, transparent 75%)',
        opacity: .43 * (1 - Math.abs(coin / 7)), transform: `translateY(${coin * 17}%)`, mixBlendMode: 'screen'}} />
      {coin >= -4 && coin <= 3 && <Img src={staticFile(`film/flyby/flyby-${n}.png`)} style={{width: '100%'}} />}
    </AbsoluteFill>;
  }
  return null;
};
export const Film: React.FC = () => (
  <AbsoluteFill style={{ background: '#0d1f1b' }}>
    <Shot name="pile"><Headline lines={story.title} len={SHOTS.pile} size={140} instant /></Shot>
    <Shot name="sort" shade={0.96}><Headline lines={story.gate} len={SHOTS.sort} color={MINT} /></Shot>
    <Shot name="ask" shade={0.8}>
      <Headline lines={story.question.caption} len={99} color={AMBER} size={104} keep />
      <div style={{ position: 'absolute', left: 80, right: 80, top: 1370, display: 'flex', flexDirection: 'column', gap: 24 }}><Bubble at={8}>{story.question.ask}</Bubble><Bubble at={34} mine>{story.question.answer}</Bubble></div>
    </Shot>
    <Shot name="final"><Headline lines={story.sorted} len={SHOTS.final} /><Totals /></Shot>
    <Shot name="gold" shade={0.75}><Sequence durationInFrames={48}><Headline lines={story.vaults} len={48} color={AMBER} size={108} /></Sequence><Sequence from={48}><Headline lines={story.end} len={99} color={MINT} size={118} keep /></Sequence></Shot>
    <Foreground />
    <Audio src={staticFile('film.wav')} />
    {(['sort', 'ask', 'final', 'gold'] as const).map(name => (
      <Sequence key={name} from={START[name] - 8} durationInFrames={18}>
        <Audio src={staticFile(`film/${name}-sweep.wav`)} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
