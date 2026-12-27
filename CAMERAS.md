# Cameras checked with Cranimator

Which cameras have been tried, how they connect and on which systems. If you use a camera that is not here, or one of these on another system, tell us in [Issues](https://github.com/sfepa/cranimator/issues): the camera, the system, the Cranimator version, and what worked and what did not.

**works** — checked, works · **partly** — works with limits, see notes · **not yet** — not supported on that system yet · **—** — not checked

## Cameras on USB (DSLR, mirrorless)

Desktop app only, through gphoto2. Test feature, in the `dslr` branch.

| Camera | Linux | macOS | Windows | Version | Notes |
| --- | --- | --- | --- | --- | --- |
| Nikon D90 | works | — | not yet | 0.19.0 test | Live picture about 640×426; Capture takes a full JPEG. Set USB to MTP/PTP and Image quality to JPEG; focus by hand (M), or the camera may refuse to shoot. |

## Phones

| Phone | How | Linux | macOS | Windows | Version | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Xiaomi Redmi Note 13 Pro (Android 16) | Cranimator Camera app, Wi-Fi | works | — | works | 0.14.0–0.18.0 | Checked on two computers on one network. The phone may ask for a “virtual printer” permission: being looked into. |

## Webcams

| Webcam | Linux | macOS | Windows | Browser | Version | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| — | | | | | | Add yours. |

## How to check a camera

1. Connect it the way the table says, open a new project and take 10 frames in a row.
2. Check that every frame arrives in full size: look at one in the full-size frame viewer.
3. Note the live picture size (Tools → Camera) and roughly how long one shot takes.
4. Write it here or in an issue.
