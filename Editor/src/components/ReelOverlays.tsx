// The intro card, scoreboard and outro card in the editor preview are the
// renderer's own components (Renderer/src), shown with Remotion's web player,
// so the preview looks exactly like the video that gets made.
import { Player, Thumbnail } from "@remotion/player"
import { cardFrames, IntroSlot, OutroSlot } from "../../../Renderer/src/components/CardSlots"
import { ScoreboardOverlay } from "../../../Renderer/src/components/ScoreboardOverlay"
import { OUTPUT_PRESETS } from "../../../Renderer/src/presets/output"
import type { HighlightReelData, ScoreboardOverlayData } from "../../../Renderer/src/types/reel"

const FPS = 30
const fill = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const

type Layer = { data: HighlightReelData }

// The intro slot is the intro card then line-ups; the outro slot is match stats then the outro card.
const IntroLayer = ({ data }: Layer) => <IntroSlot data={data} fps={FPS} />
const OutroLayer = ({ data }: Layer) => <OutroSlot data={data} fps={FPS} />

const ScoreLayer = (props: ScoreboardOverlayData) => <ScoreboardOverlay {...props} />

const size = (presetId: string) => OUTPUT_PRESETS[presetId] ?? OUTPUT_PRESETS.landscape!

/** The intro or outro slot, animating as in the video. A still shows `frame` (default: the intro/outro card itself). */
export function CardPreview({ kind, data, presetId, playing = true, frame }: { kind: "intro" | "outro"; data: HighlightReelData; presetId: string; playing?: boolean; frame?: number }) {
  const f = cardFrames(data, FPS)
  const durationFrames = Math.max(1, kind === "intro" ? f.intro : f.outro)
  const { width, height } = size(presetId)
  const common = { component: kind === "intro" ? IntroLayer : OutroLayer, durationInFrames: durationFrames, compositionWidth: width, compositionHeight: height, fps: FPS, inputProps: { data } }
  // Default still: the middle of the intro card, or of the outro card (after the stats).
  const still = kind === "intro"
    ? (f.introCard > 0 ? Math.round(f.introCard / 2) : Math.round(f.lineups / 2))
    : (f.outroCard > 0 ? f.stats + Math.round(f.outroCard / 2) : Math.round(f.stats / 2))
  if (!playing) return <Thumbnail {...common} frameToDisplay={Math.min(durationFrames - 1, Math.max(0, frame ?? still))} style={fill} />
  return <Player {...common} autoPlay controls={false} clickToPlay={false} style={fill} />
}

/** The scoreboard as the video draws it, for the current score and scorer. */
export function ScoreboardPreview({ presetId, ...props }: ScoreboardOverlayData & { presetId: string }) {
  const { width, height } = size(presetId)
  return <Thumbnail component={ScoreLayer} inputProps={props} compositionWidth={width} compositionHeight={height} durationInFrames={1} fps={FPS} frameToDisplay={0} style={{ ...fill, pointerEvents: "none" }} />
}
