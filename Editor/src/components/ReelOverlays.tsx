// The intro card, scoreboard and outro card in the editor preview are the
// renderer's own components (Renderer/src), shown with Remotion's web player,
// so the preview looks exactly like the video that gets made.
import { Player, Thumbnail } from "@remotion/player"
import { IntroCard } from "../../../Renderer/src/components/IntroCard"
import { OutroCard } from "../../../Renderer/src/components/OutroCard"
import { ScoreboardOverlay } from "../../../Renderer/src/components/ScoreboardOverlay"
import { OUTPUT_PRESETS } from "../../../Renderer/src/presets/output"
import type { HighlightReelData, ScoreboardOverlayData } from "../../../Renderer/src/types/reel"

const FPS = 30
const fill = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const

type Layer = { data: HighlightReelData; durationFrames: number }

const IntroLayer = ({ data, durationFrames }: Layer) => <IntroCard {...data.intro} durationFrames={durationFrames} fps={FPS} />

const OutroLayer = ({ data, durationFrames }: Layer) =>
  data.outro ? (
    <OutroCard finalScore={data.outro.finalScore} sponsorLogoUrls={data.outro.sponsorLogoUrls} durationSeconds={data.outro.durationSeconds}
      durationFrames={durationFrames} fps={FPS} homeTeam={data.intro?.title} opponent={data.intro?.opponent}
      homeBadgeUrl={data.intro?.homeBadgeUrl ?? data.intro?.imageUrl} awayBadgeUrl={data.intro?.awayBadgeUrl} credit={data.credit} />
  ) : null

const ScoreLayer = (props: ScoreboardOverlayData) => <ScoreboardOverlay {...props} />

const size = (presetId: string) => OUTPUT_PRESETS[presetId] ?? OUTPUT_PRESETS.landscape!

/** The intro or outro card, animating as in the video. */
export function CardPreview({ kind, data, presetId, playing = true, frame }: { kind: "intro" | "outro"; data: HighlightReelData; presetId: string; playing?: boolean; frame?: number }) {
  const seconds = kind === "intro" ? data.intro.durationSeconds : data.outro?.durationSeconds ?? 0
  const durationFrames = Math.max(1, Math.ceil(seconds * FPS))
  const { width, height } = size(presetId)
  const common = { component: kind === "intro" ? IntroLayer : OutroLayer, durationInFrames: durationFrames, compositionWidth: width, compositionHeight: height, fps: FPS, inputProps: { data, durationFrames } }
  if (!playing) return <Thumbnail {...common} frameToDisplay={Math.min(durationFrames - 1, frame ?? Math.round(durationFrames / 2))} style={fill} />
  return <Player {...common} autoPlay controls={false} clickToPlay={false} style={fill} />
}

/** The scoreboard as the video draws it, for the current score and scorer. */
export function ScoreboardPreview({ presetId, ...props }: ScoreboardOverlayData & { presetId: string }) {
  const { width, height } = size(presetId)
  return <Thumbnail component={ScoreLayer} inputProps={props} compositionWidth={width} compositionHeight={height} durationInFrames={1} fps={FPS} frameToDisplay={0} style={{ ...fill, pointerEvents: "none" }} />
}
