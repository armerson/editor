// The two card "slots" in a reel. The intro slot is the intro card then the
// line-ups card; the outro slot is the match stats card then the outro card.
// The reel, the on-device render and the editor preview all use these, so
// timing and looks stay the same everywhere.
import React from 'react';
import { Sequence } from 'remotion';
import type { HighlightReelData } from '../types/reel';
import { IntroCard } from './IntroCard';
import { OutroCard } from './OutroCard';
import { LineupsCard, StatsCard } from './MatchCards';
import { scorersBySide } from '../lib/lineupNames';

const frames = (seconds: number | undefined, fps: number) => (seconds && seconds > 0 ? Math.ceil(seconds * fps) : 0);

type SlotData = Pick<HighlightReelData, 'intro' | 'outro' | 'lineups' | 'stats' | 'scoreboard' | 'credit' | 'cardBackground' | 'goals'>;

/** Frame lengths of each card, and of the two slots. Cards with nothing to show take no time. */
export function cardFrames(data: Partial<SlotData>, fps: number) {
  // durationSeconds === 0 means the editor turned the intro off; undefined means the old default of 3 s.
  const introCard = frames(data.intro?.durationSeconds ?? 3, fps);
  const hasLineups = !!data.lineups && (data.lineups.home.length > 0 || data.lineups.away.length > 0);
  const lineups = hasLineups ? frames(data.lineups!.durationSeconds, fps) : 0;
  const stats = data.stats && data.stats.rows.length > 0 ? frames(data.stats.durationSeconds, fps) : 0;
  const outroCard = data.outro ? frames(data.outro.durationSeconds, fps) : 0;
  return { introCard, lineups, intro: introCard + lineups, stats, outroCard, outro: stats + outroCard };
}

const teams = (data: Partial<SlotData>) => ({
  homeTeam: data.intro?.title,
  awayTeam: data.intro?.opponent,
  homeBadgeUrl: data.intro?.homeBadgeUrl ?? data.intro?.imageUrl,
  awayBadgeUrl: data.intro?.awayBadgeUrl,
  accentColor: data.scoreboard?.accentColor,
});

/** Intro card, then line-ups. Place it in a Sequence as long as `cardFrames().intro`. */
export const IntroSlot: React.FC<{ data: SlotData; fps: number }> = ({ data, fps }) => {
  const f = cardFrames(data, fps);
  return (
    <>
      {f.introCard > 0 && (
        <Sequence durationInFrames={f.introCard} name="Intro card">
          <IntroCard {...data.intro} durationFrames={f.introCard} fps={fps} background={data.cardBackground} accentColor={data.scoreboard?.accentColor} />
        </Sequence>
      )}
      {f.lineups > 0 && (
        <Sequence from={f.introCard} durationInFrames={f.lineups} name="Line-ups">
          <LineupsCard {...data.lineups!} {...teams(data)} durationFrames={f.lineups} background={data.cardBackground} />
        </Sequence>
      )}
    </>
  );
};

/** Match stats, then the outro card. Place it in a Sequence as long as `cardFrames().outro`. */
export const OutroSlot: React.FC<{ data: SlotData; fps: number }> = ({ data, fps }) => {
  const f = cardFrames(data, fps);
  return (
    <>
      {f.stats > 0 && (
        <Sequence durationInFrames={f.stats} name="Match stats">
          <StatsCard {...data.stats!} {...teams(data)} durationFrames={f.stats} background={data.cardBackground} />
        </Sequence>
      )}
      {f.outroCard > 0 && data.outro && (
        <Sequence from={f.stats} durationInFrames={f.outroCard} name="Outro card">
          <OutroCard
            finalScore={data.outro.finalScore}
            sponsorLogoUrls={data.outro.sponsorLogoUrls}
            durationSeconds={data.outro.durationSeconds}
            durationFrames={f.outroCard}
            fps={fps}
            background={data.cardBackground}
            homeTeam={data.intro?.title}
            opponent={data.intro?.opponent}
            homeBadgeUrl={data.intro?.homeBadgeUrl ?? data.intro?.imageUrl}
            awayBadgeUrl={data.intro?.awayBadgeUrl}
            credit={data.credit}
            accentColor={data.scoreboard?.accentColor}
            homeScorers={scorersBySide(data.goals).home}
            awayScorers={scorersBySide(data.goals).away}
          />
        </Sequence>
      )}
    </>
  );
};
