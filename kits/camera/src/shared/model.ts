import type { ModelStatement } from "@explore/protocol";

/** What both camera components honestly model (SPEC.md §4, "Honesty"). */
export const CAMERA_MODEL: ModelStatement = {
  models:
    "An ideal thin lens (1/f = 1/u + 1/v) focused by moving the whole lens, with a round aperture. Blur spot = defocus f²·|d − s| / (N·d·(s − f)) plus diffraction (an Airy disc, 2.44·λ·N) in quadrature. Sharp means within the sensor diagonal ÷ 1500. Exposure in stops: light + log₂(ISO/100) − log₂(N²/t). Grain is shot noise from the light collected. Motion smear is speed × shutter time × magnification.",
  assumes: [
    "Subjects are flat cut-outs, each at one distance; the ground is blurred in bands of depth.",
    "Defocus is drawn as a soft blur of the right size, except point lights, which are drawn as true discs.",
    "The sensor is linear and clips at white and black; the camera is held still.",
    "The diagram isn't to scale: distances are compressed and the lens side stretched, but angles and the close-up are true.",
  ],
  cannotShow: [
    "Lens aberrations, vignetting, or blade-shaped and cat's-eye bokeh.",
    "Focus breathing of real zooms, and wide-angle stretch at the edges.",
    "Rolling shutter, flash, camera shake, read noise in deep shadows, white balance and colour.",
  ],
};
