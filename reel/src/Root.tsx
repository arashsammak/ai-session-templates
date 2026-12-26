import React from 'react';
import { Composition } from 'remotion';
import { loadFont } from '@remotion/fonts';
import { staticFile } from 'remotion';
import { Reel } from './Reel';
import { FILM_FPS, FILM_FRAMES, Film } from './Film';
import { Label } from './Label';
import reel from '../data/reel.json';
import cuts from '../data/cuts.json';

for (const [file, unicodeRange] of [['arabic', 'U+0600-06FF,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF'], ['latin', 'U+0000-00FF,U+2000-200B,U+2010-206F']])
  loadFont({ family: 'Estedad', url: staticFile(`estedad-${file}-wght-normal.woff2`), weight: '100 900', unicodeRange });
const fps = 30;
export const Root: React.FC = () => (
  <>
    <Composition id="Film" component={Film} fps={FILM_FPS} width={1080} height={1920} durationInFrames={FILM_FRAMES} />
    <Composition id="Reel" component={Reel} fps={fps} width={1080} height={1920} durationInFrames={Math.round((cuts.duration + reel.end.seconds) * fps)} />
    <Composition id="Label" component={Label} fps={1} width={1456} height={400} durationInFrames={1} defaultProps={{ name: 'اجاره', amount: '۲۵٬۰۰۰٬۰۰۰' }} />
  </>
);
