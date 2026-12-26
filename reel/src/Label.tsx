import React from 'react';
import { AbsoluteFill } from 'remotion';
/** White-on-black print for one wooden block. Blender uses it as a mask for the ink. */
export const Label: React.FC<{ name: string; amount: string }> = ({ name, amount }) => (
  <AbsoluteFill dir="rtl" style={{ background: '#000', color: '#fff', fontFamily: 'Estedad', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: '0 90px', fontWeight: 800 }}>
    <span style={{ fontSize: name.length > 11 ? 112 : 138, whiteSpace: name.length > 11 ? 'normal' : 'nowrap', maxWidth: 700 }}>{name}</span><span style={{ fontSize: name.length > 11 ? 112 : 122, fontWeight: 700 }}>{amount}</span>
  </AbsoluteFill>
);
