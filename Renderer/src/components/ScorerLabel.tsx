import React from 'react';

/** "⚽ Name" with a real gap: a plain space all but vanishes beside the emoji at small sizes. */
export const ScorerLabel: React.FC<{ name: string }> = ({ name }) => (
  <>
    <span style={{ marginRight: '0.4em' }}>⚽</span>
    {name}
  </>
);
