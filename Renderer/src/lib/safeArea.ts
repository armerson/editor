// Instagram Reels / TikTok draw their own controls over a 9:16 video: the top
// ~13% (Reels, Friends, account and audio) and the bottom ~24% (caption,
// username, buttons). On a tall frame, anything that must be seen stays
// between them. Wider frames have no such overlay.

export const isTallFrame = (width: number, height: number) => height > width * 1.3;

/** Pixels to keep clear at the top and bottom of the frame. */
export function safeArea(width: number, height: number): { top: number; bottom: number } {
  if (!isTallFrame(width, height)) return { top: 0, bottom: 0 };
  return { top: Math.round(height * 0.13), bottom: Math.round(height * 0.24) };
}
