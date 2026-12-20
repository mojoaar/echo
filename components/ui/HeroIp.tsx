'use client';

import { useState } from 'react';
import SeasonalEffect from './SeasonalEffect';
import TypeOnText from './TypeOnText';

export default function HeroIp({ text }: { text: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      <TypeOnText text={text} onComplete={() => setLoaded(true)} />
      <SeasonalEffect active={loaded} />
    </>
  );
}
