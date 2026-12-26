import React from 'react';
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import reel from '../data/reel.json';
import cuts from '../data/cuts.json';

type Caption = { start: number; end: number; text: string; highlight?: string };
type Insert = { start: number; end: number; file: string }; // a clip or picture from public/, shown over the talking video
const captions: Caption[] = reel.captions;
const inserts = reel.inserts as Insert[];
const font = 'Estedad, sans-serif';

const CaptionLine: React.FC<{ c: Caption }> = ({ c }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const inn = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 7 });
  const [before, after] = c.highlight && c.text.includes(c.highlight) ? [c.text.slice(0, c.text.indexOf(c.highlight)), c.text.slice(c.text.indexOf(c.highlight) + c.highlight.length)] : [c.text, null];
  return (
    // bottom 460px stays free for Instagram's own buttons and caption
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 460 }}>
      <div dir="rtl" style={{ fontFamily: font, fontWeight: 800, fontSize: 66, lineHeight: 1.45, color: '#fff', textAlign: 'center', maxWidth: 960, padding: '14px 40px', borderRadius: 24, background: 'rgba(7,9,11,.78)', opacity: inn, transform: `translateY(${(1 - inn) * 24}px)` }}>
        {before}{after !== null && <><span style={{ color: reel.accent }}>{c.highlight}</span>{after}</>}
      </div>
    </AbsoluteFill>
  );
};
const Title: React.FC = () => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), len = reel.titleSeconds * fps;
  const inn = spring({ frame: frame + 6, fps, config: { damping: 200 }, durationInFrames: 12 });
  const out = interpolate(frame, [len - 6, len], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ alignItems: 'center', paddingTop: 270, opacity: out }}>
      <div dir="rtl" style={{ fontFamily: font, fontWeight: 900, fontSize: 92, lineHeight: 1.4, whiteSpace: 'pre-line', textAlign: 'center', color: '#07090b', background: reel.accent, padding: '18px 48px', borderRadius: 28, transform: `scale(${0.92 + 0.08 * inn})` }}>{reel.title}</div>
    </AbsoluteFill>
  );
};
const End: React.FC = () => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const inn = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 15 });
  return (
    <AbsoluteFill style={{ background: '#07090b', justifyContent: 'center', alignItems: 'center' }}>
      <div dir="rtl" style={{ fontFamily: font, fontWeight: 900, fontSize: 96, lineHeight: 1.5, color: '#fff', textAlign: 'center', maxWidth: 860, opacity: inn, transform: `translateY(${(1 - inn) * 30}px)` }}>{reel.end.text}</div>
      <div style={{ height: 12, width: 420 * inn, background: reel.accent, borderRadius: 6, marginTop: 36 }} />
    </AbsoluteFill>
  );
};
export const Reel: React.FC = () => {
  const { fps } = useVideoConfig(), f = (s: number) => Math.round(s * fps);
  const media: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
  return (
    <AbsoluteFill style={{ background: '#07090b' }}>
      <Sequence durationInFrames={f(cuts.duration)}><OffthreadVideo src={staticFile('cut.mp4')} style={media} /></Sequence>
      {inserts.map((x, i) => (
        <Sequence key={i} from={f(x.start)} durationInFrames={f(x.end - x.start)}>
          {/\.(png|jpe?g|webp)$/i.test(x.file) ? <Img src={staticFile(x.file)} style={media} /> : <OffthreadVideo muted src={staticFile(x.file)} style={media} />}
        </Sequence>
      ))}
      {captions.map((c, i) => <Sequence key={i} from={f(c.start)} durationInFrames={Math.max(1, f(c.end) - f(c.start))}><CaptionLine c={c} /></Sequence>)}
      {reel.title && <Sequence durationInFrames={f(reel.titleSeconds)}><Title /></Sequence>}
      {reel.end.seconds > 0 && <Sequence from={f(cuts.duration)}><End /></Sequence>}
    </AbsoluteFill>
  );
};
