# Cameras checked with Cranimator

Photographic cameras (DSLR, mirrorless, compact) that have been tried with Cranimator, and on which systems. Webcams and phones are expected to work; tell us if one does not. If you use a camera that is not here, or one of these on another system, tell us in [Issues](https://github.com/sfepa/cranimator/issues): the camera, the system, the Cranimator version, and what worked and what did not.

**works** — checked, works · **partly** — works with limits, see notes · **not yet** — not supported on that system yet · **—** — not checked

## Cameras on USB (DSLR, mirrorless, compact)

Desktop app only, through gphoto2. Test feature, in the `dslr` branch.

| Camera | Linux | macOS | Windows | Version | Notes |
| --- | --- | --- | --- | --- | --- |
| Nikon D90 | works | — | not yet | 0.19.0 test | Live picture about 640×426; Capture takes a full JPEG. Set USB to MTP/PTP and Image quality to JPEG; focus by hand (M), or the camera may refuse to shoot. |
| Canon PowerShot G10 | works | — | not yet | 0.19.0 test | Live picture only 320×240, and its colours differ from the photo (more blue, darker); Capture takes a full JPEG with a short delay. Works without a memory card; a faulty card made the camera answer “PTP Device Busy”. Set white balance by hand in the camera. |

## How to check a camera

1. Connect the camera by USB (Camera window → Camera on USB), open a new project and take 10 frames in a row.
2. Check that every frame arrives in full size: look at one in the full-size frame viewer.
3. Note the live picture size (Tools → Camera) and roughly how long one shot takes.
4. Write it here or in an issue.
