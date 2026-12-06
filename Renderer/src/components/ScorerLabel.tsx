import React from 'react';

/** How long the scorer line flashes "GOAL!" before showing the scorer. */
export const GOAL_FLASH_SECONDS = 1.6;

/** "⚽ Name" with a real gap: a plain space all but vanishes beside the emoji at small sizes. */
export const ScorerLabel: React.FC<{ name: string }> = ({ name }) => (
  <>
    <span style={{ marginRight: '0.4em' }}>⚽</span>
    {name}
  </>
);

/**
 * The scorer line: "⚽ GOAL!" flashing (yellow/white, about five times a
 * second) for the first moments after a goal, then the scorer's name.
 * `flash` is seconds since the goal while flashing, else undefined.
 */
export const ScorerLine: React.FC<{ name: string; flash?: number }> = ({ name, flash }) => {
  if (flash === undefined || flash >= GOAL_FLASH_SECONDS) return <ScorerLabel name={name} />;
  const on = Math.floor(flash * 5) % 2 === 0;
  return (
    <span style={{ color: on ? '#facc15' : '#ffffff', fontWeight: 900, letterSpacing: '0.12em' }}>
      <span style={{ marginRight: '0.4em' }}>⚽</span>GOAL!
    </span>
  );
};
