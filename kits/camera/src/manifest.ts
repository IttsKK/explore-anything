import { defineKit } from "@explore/protocol";
import { optics } from "./optics/spec.ts";
import { photo } from "./photo/spec.ts";

export { optics, photo };

const camera = defineKit({
  id: "camera",
  name: "Camera",
  version: "0.1.0",
  goodFor: ["a lens drawn with its rays", "the photo it takes: blur, brightness, motion, grain", "aperture, shutter, ISO, focus, focal length"],
  teaching: [
    "Photography lessons use camera.photo (what the camera records: blur, brightness, motion smear, grain) beside camera.optics (why: rays through the lens). Give both the same camera and subjects, written as the same formulas, so one slider moves both.",
    "When a step's lever is the aperture (or focus, focal length, distance) and the lesson isn't about brightness, keep the photo exposed at every end of the slider: drive the shutter from the f-number, t: \"N^2 / 2^ev\" with ev the scene light (+ log2(ISO/100)). Keep t within 1/8000–30 s at both ends. A fixed shutter washes f/1.4 out to white and turns f/16 black.",
    "Frame people so their head stays in: keep a person at least focal ÷ 35 metres away on full frame (85 mm: 2.4 m) and focused on. Put background subjects inside the view (|x| under about 0.2 × their distance at 85 mm) so the blur has something to show. Copy kits/camera/examples/portrait-blur.json for a portrait.",
    "A blur goal should also require the subject sharp, subjects.<id>.topInFrame, and exposure between -1 and 1, so a washed-out, black or cropped picture never counts as done.",
  ],
  components: [photo, optics],
});

export default camera;
