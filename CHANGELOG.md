# Changelog

## 0.19.0 — 2026-12-27

Recent projects: a trash button on each row removes a project from the list (a project folder on disk stays; a project kept only in the browser is deleted, after a question). New projects start with the default drawing colour in Guides, instead of the last colour used. The project name at the top is brighter. Export names use the scene’s name as it is written (Project_Scene_01_0001.png), not a short number (sc01). The trash button sits inside each project’s box in Recent projects. Short play is back on the bottom bar (key 6). Frames selected side by side on the timeline share one blue frame. Tools → Camera: Camera… is green with a camera icon and comes first; Reconnect has an icon. Buttons in a row stay on one line everywhere: when room runs out, their words shrink. Reference: for an image sequence the panel shows which picture is under the playhead and its file name (for sequences added from this version on). LIVE moved between frames (lock off) now plays in its place: arrows, Play, Ping-pong and Short play go through it in timeline order; Short play ends on LIVE. The timeline keeps room for its scroll bar from the start, so it no longer jumps up when the frames stop fitting. New Preferences window (Project menu): buttons, descriptions and, in the desktop app, folders. Descriptions are off by default everywhere, also in dialogs and on the start screen: each one is in the (i) next to its control. Desktop app: the folder for new projects can be typed or chosen, and kept for the next projects (on the start screen or in Preferences); exports go straight into a folder with no question afterwards — by default the Export folder in the project, changeable in the Export window (the project remembers it) or in Preferences; a toast offers Show in folder. An MP4 or MOV never replaces a file of the same name. Each project also keeps its own onion strength and frame counts, Short play length, Toggle speed, timeline frame size (the timeline opens as it was left) and capture settings (shutter sound, delay, frame averaging); projects made earlier start with the values in use now. Preferences is now one window with pages on the left: Files & folders (desktop folders, export file names with {project}, {scene}, {date}), Look (buttons shown as examples, descriptions, pressed buttons: amber frame or blue fill), New project (what a new project starts with: resolution, frame rate, project frame, drawing colour, onion skin, timeline frame size, Short play, Toggle speed, capture settings) and Keyboard shortcuts (with search; also the ? key); a search box finds a setting on any page. The Project menu no longer repeats Buttons, Show descriptions and Keyboard shortcuts. About links to the project site. With Icons, all Tools tabs stand in one row. Capture always shows its icon and its name, in every button mode.

## 0.18.0 — 2026-12-24

Remove in Reference and Clear marks in Correct are icon buttons, so each row fits on one line. Recent projects show a picture of each project. The picture shows which camera is in use: the webcam’s name, or the phone app, or the phone in the browser. Tools tabs follow the work: Camera, Capture, Onion, Guides, Reference, Audio, Correct, Proof. A video reference shows each of its frames once when its frame rate matches the scene (before, some frames showed twice). The start window keeps long folder paths inside their boxes. The onion skin icon shows a frame and the two before it. The Export window keeps one size for image sequences and video. Every Remove, Delete and Clear button in the Tools tabs, and Remove mark on the timeline, is the same trash icon.

## 0.17.0 — 2026-12-17

One Camera dialog (Project menu, Camera…, the button on the Camera tab, and Connect camera… in the view) for a webcam or a phone; at start no camera is opened by itself, the view offers the dialog with the last camera chosen in it. The no-camera card shows only on LIVE; on shot frames a small No camera badge at the top right leaves them free to edit. One Rotate button, a quarter turn each press. The timeline height slider by the playback buttons is gone: drag the bar above the frames, or Alt + wheel. Video export: every size but As shot keeps the project’s shape. Curves follow the drawing layer opacity at once. Stabilization: Analyze works again after a cancelled run. The shortcut list calls K the soft proof. View zoom button: Camera (whole picture), Project (the project frame fills the window, Ctrl+2), 1:1, Custom. The computer and the screen no longer go to sleep while a time-lapse runs. Cranimator is free software under the GNU GPL, version 3 or later; About shows the copyright and the licence. New projects start with the project frame shown. Phone Shot quality (the former On Capture) also in Tools → Camera while a phone is connected. While a time-lapse runs, the Capture button counts down and stops it when pressed, instead of looking disabled. Icons for the Reference, Audio and Correct buttons; a divider before the zoom button. The browser version opens a project folder made by the desktop app (choose the folder). Desktop: an experimental macOS build (universal, for Intel and Apple silicon Macs, macOS 13 or later), unsigned for now; it asks for the camera and the local network on first use and has the usual Mac menu (Cmd+Q, copy and paste in text fields).

## 0.16.0 — 2026-12-16

Scenes are named Scene 01, Scene 02…; black and white view of the tones: a new Proof mode, Black and white (tones), also B/W in the full-resolution view (key B); what is switched on while working — onion skin, stabilization, project frame and guides, loop, proof, camera orientation and so on — belongs to each project: a new project starts with it all off, a project in work keeps its own; focus Lock works from Auto too: let the camera focus, then press Lock. Proof tab: the Mode list has no Off (the Proof button turns it off), and only the options of the chosen mode are shown — High-contrast B/W settings for that mode, Key colour for the keying modes. The Key tab is called Proof now: keying is one of its soft proof modes. Stabilized frames carry a small blue mark-frame badge on the timeline; a click on it leaves that frame as shot (the badge is crossed out), another click stabilizes it again. With a phone, the flash and the shutter sound answer the press at once, also when the previous photo is still on its way. The Proof tab shows one (i) beside the Mode list that explains the chosen mode, and only the settings that mode uses: Key colour, Tolerance and Softness for matte, composite and evenness; Spill suppression and Composite over only for the composite; Threshold and Softness for high-contrast B/W. The proof mode in use is shown at the top right of the view. The Stab button is gone from the bar above the timeline (S and the Correct tab still switch stabilization).

## 0.15.0 — 2026-12-15

In and Out can sit anywhere on the timeline, on the shot frames or on the reference past them, and playback follows them; white balance gets a Manual button (the kelvin slider works only in Manual) and Lock holds whichever of Auto, Manual or Pick is on; Project settings: a Project info section with the folder in an address line (select, copy, or type a folder and press Enter) and an Open folder button at its end, the project size under it, the dialog keeps its size; Notes button between Full screen and Tools; Path tools get a Delete button; timeline lane headers are wider, the eye and the lane icon side by side, the lane icon turns into an arrow under the pointer and folds the lane, a folded lane keeps its icons; Tools headings fold only by their arrow; stabilization: Set marks, Edit marks (move, resize, search area by the corner of the dashed box), Clear marks, and nothing is analysed until Analyze all frames is pressed; Cranimator and the phone app tell when one of them is older than the other; About without the description. Camera orientation: Mirror, Flip, Rotate left and Rotate right as icon buttons. Onion: the boxes for previous and next frames line up. Export names: Project_Scene_0001.png with the scene name once the scene is renamed, Project_sc01_0001.png otherwise.

## 0.14.0 — 2026-12-10

Cranimator Camera, an app for Android phones: works on a Wi-Fi without internet or on the phone’s hotspot, type the address the phone shows once and it reconnects by itself; real exposure, focus and white balance locks against flicker. Capture from the phone: a Capture button in the app, its volume buttons or a Bluetooth selfie remote. The Phone as a camera window shows the app and the browser page side by side, each with its own settings; a phone link that goes quiet (Wi-Fi dropped) is noticed within seconds and reconnects by itself. Resolution lists mark the camera’s largest size (for a phone: its photo size); motion path opacity; the app folds its address away once connected. Project resolution (the film) and camera resolution are now separate: a dashed project frame on the picture shows what goes into the film, export crops to it at the project size, a note compares the two; phone photos come at the camera resolution, not always at the phone’s largest. The app has its own Onion (the phone’s last photo, or the frame Cranimator sends when the onion frame is a different one; opacity set on the phone) and Guides (drawing layer, motion path, project frame), each switched on the phone (onion opacity follows Cranimator). Project resolution lists only standard sizes; camera resolution has Auto — the smallest size the camera gives that still covers the project — and the camera list shows only sizes the camera really gives. Marked frames have a stripe in the mark colour and a star with a white outline, and the mark’s comment shows on the picture under the frame counter; a red (!) next to the camera resolution warns when the camera cannot reach the project size. The app has its own On Capture choice (best quality, full photo, live picture) and offers its real largest photo size. Reference videos play their sound with the frames (Play its sound, in the Reference tab); the audio track folds into a thin strip like a reference (click its icon). Phone as a camera now sits under Project settings in the Project menu, Keyboard shortcuts under Buttons. With an audio track and no reference, the scene runs to the end of the audio: play and step through it like through a reference video (a reference video wins when there is one). The camera resolution list has no Auto item any more: a new project starts on the smallest camera size that covers it, and the list shows that size. Focus on the Camera tab is one block: Auto, Manual, Lock and the distance slider. Manual is switched on and off by its own button; only in Manual does a click on the picture or a tap on the phone screen set the focus point, and the slider works; Lock (in Manual) keeps the focus from any change and Auto waits until it is released. White balance is one block too: Auto, Pick (click something white or light grey in the picture), Lock (keeps the colours and holds the other choices until it is released) and light sources (daylight, cloudy, lamp…) for the phone app; a camera that cannot take colour gains keeps its own balance still and Cranimator corrects the picture and every shot. Several people on one Wi-Fi: the app works with one computer at a time and refuses any other while it is connected (the other computer is told who has the phone and does not retry); only the same computer may come back, another one only after 15 s of silence or when the phone is released (hold the panel on the phone). Cranimator remembers its phone: if a different phone answers at the same address, it leaves at once without sending or changing anything, and asks. Cranimator Camera 1.4.0: tap to focus, white balance gains and light sources; shutter sound on the phone (Sound: on/off). In the resolution lists a size smaller than the project is marked (!); on the Camera tab the list stands at the right edge, with its own place for the red (!). Phone as a camera: On Capture is set to the best quality by default, for the app and for the browser page. A click outside any window closes it, like Close. Project settings: Delete project… stands at the left, away from Close. With Show the project frame on, the composition guides (grid 3×3 / 4×4 / 6×6, centre cross, safe area, aspect mask) fit the project frame; without it, the camera picture, and the phone app shows them too. Drawing layer and motion path: icon buttons in groups (Brush: pen, line, eraser; Curves: curve, edit, delete; Path: draw, edit); Edit moves points and handles, a click on a line chooses the curve, Delete removes the chosen point; Enter (or Esc) finishes a curve or path and puts the tool away; path numbers Absolute (timeline frames) or Relative (from 1). The Mark button lights on a marked frame and puts or takes away the mark; for a test, marks are white and the pop-up holds only the comment. Badges at the top right of the view: Stabilized and Time-lapse (shots left, next in …). Registration marks can be moved, resized and deleted with Set marks. Tools headings sit on a darker band. Key: the note on reading the proof moved next to Mode. Onion skin has a light-bulb icon. Reference position: Move, Flip horizontally and Flip vertically as icon buttons, a number box beside X, Y, Scale and Rotate. In and Out show handles on the ruler that can be dragged. Scrubbing plays a slice of sound long enough to hear. While playing, the real frame rate shows at the top right, red when the computer cannot keep up. The phone battery shows in the view’s notes, with a red badge at 15% or less. Notes (top bar): one for the project (shooting setup) and one for each scene (from the script), saved with the project; the button lights when there are notes. Timeline: an eye on each reference lane shows or hides it, an eye on the audio lane turns the sound track off or on. Tools headings fold their section with a click, remembered. With stabilization on, the phone gets the aligned onion frame. Edit curves and paths: Alt+drag a sharp point pulls its handles out; a click on the chosen line adds a point there without changing its shape; with an end point chosen, a click elsewhere carries the line on. Motion path: “Next shot” is now “From LIVE”. In and Out buttons light while set; pressing again hides the handle and keeps its place, Clear In/Out resets both. Curves and paths keep their shape and place when the scene’s proportions change (another camera, the first full phone photo); before, a path could look stretched. Cranimator Camera: the screen dims after 90 s without a touch (Dim: on/off), a tap wakes it; the battery level goes to Cranimator

## 0.13.0 — 2026-12-10

Desktop app: each project lives in its own folder (shots in sc01_cap, sc02_cap …, the project file Name.cranim, sound and references in sc01_media), saved as you work, opened from any computer; Open project folder; Clear history in Recent projects. Reduce flicker (view and export). Shutter sounds to choose from. Phone shots appear at once and Capture is free again as soon as the phone has taken the photo; the full photo follows in the background. New Correct tab (registration-mark stabilizer and Reduce flicker) in place of the X-Sheet. Arrows and Play work along a reference past the shot frames, even with no frames yet. Simpler Capture tab and Project menu

## 0.12.0 — 2026-12-09

Rotate the camera picture by 90° either way (or 180°) on the Camera tab, for upright shots; frames are saved turned; the phone page moves to cranimator-camera.netlify.app; desktop app for Windows (portable or installer) and Linux (AppImage or .deb) with its own storage and a portable mode

## 0.11.0 — 2026-12-09

New logo (the viewfinder catches the frame) and a different reading of “cr” each time; project files are now .cranim; double-click a frame for a full-resolution view (fit / 1:1, zoom, pan, ← →); Reset to defaults really resets the camera, the phone too; iPhone works by video frames when it cannot take full photos

## 0.10.3 — 2026-12-09

Save project as… makes a full copy under a new name (the Save button is gone: frames are kept automatically); phone capture modes: full photo, fast full-size video frame or live picture, with the time of the last shot shown on the Camera tab

## 0.10.2 — 2026-12-09

Save button next to Project that turns amber after 10 min and red after 30 min of unsaved changes; resolution lists show what the connected camera can give and mark larger sizes as scaled; messages appear at the top, clear of the buttons; the phone page address is built in; equal start buttons

## 0.10.1 — 2026-12-09

Phone camera reconnects by itself after a dropped Wi-Fi link or a reload, with the same QR code every time; changing the resolution no longer drops the camera; Reset to defaults for the camera settings

## 0.10.0 — 2026-12-08

Phone as a camera through the browser: pair any phone (Android or iPhone) by QR code, live picture over Wi-Fi, full-resolution photos on Capture, phone exposure, focus and white balance controlled from the Camera tab

## 0.9.6 — 2026-12-08

Projects are saved as one project file

## 0.9.5 — 2026-12-08

Set marks mode also ends with a click on the timeline (as well as Esc or the Set marks button)

## 0.9.4 — 2026-12-08

Stabilize by registration marks: set 1–3 marks on a shot frame, every frame is aligned (shift and rotation) with a Stab on/off view (S), live offset read-out and aligned live view, “!” on frames to check, Alt + arrows to nudge by hand, optional stabilization in export

## 0.9.3 — 2026-12-08

Export names Project_sc01_0001.png / Project_sc01_v01.mp4 with an optional new version on every export and a live preview of the name; project size in Project settings and Purge unused data (deleted frames and leftovers); videos now use standard BT.709 TV-range colour for editors; Scene menu next to Project

## 0.9.2 — 2026-12-08

New logo (red tile with viewfinder corners and a hold sign); Version history only in About; selected frames outlined again on the timeline; source code split into parts on GitHub, built into one file

## 0.9.1 — 2026-12-07

Play backwards button (Shift+Space); new First / Back / Fwd icons; a frame with a longer exposure shows its picture once with a grey hold area; thinner drawing lines (max size halved); smaller slider knobs; compact About with a separate Version history; star marks on frames with colour and comment (B)

## 0.9.0 — 2026-12-06

Logo with the version under it; Motion path guide (path split into planned frames, easing presets and a custom curve editor with spacing chart); video export uses the real shot size, allows upscaling and warns when the camera gives less than chosen; MP4/MOV files made more compatible with editors (edit list, pixel aspect, bit-rate box, composition offsets)

## 0.8.1 — 2026-12-06

Tools panel name; LIVE can be dragged back to the end (drop on the right half of a frame or after the last frame); camera name shown and list refreshed when cameras connect

## 0.8.0 — 2026-12-06

Several reference layers with their own tracks, reference video split into frames, movable LIVE frame with a lock, view zoom and pan (Fit / Custom / 1:1), Onion skin button with next frames, ×1 ×2 ×3 exposure buttons, Inspector panel, softer interface colours

## 0.7.0 — 2026-12-06

Reference track above the frames, layer icons on the timeline, compact scale controls, scene totals in the counter, descriptions as (i) tooltips with a switch in the Project menu, top bar always icons + text

## 0.6.0 — 2026-12-06

Reference track on the timeline (scene length follows the reference, minimize / maximize), editable Bézier curves, playing only the selected frames, Import frames and Buttons moved into the Project menu, quieter timeline scale controls

## 0.5.0 — 2026-12-05

Projects with scenes, start screen (new / recent / open), Project menu, timeline zoom limited by frame proportions, icons + text by default

## 0.4.0 — 2026-12-05

Keying soft proof, timeline height, collapsible panel, full-screen dock, icon buttons

## 0.3.0 — 2026-12-05

Timeline zoom, ruler and playhead scrubbing, histogram, unified Export, Scene menu

## 0.2.0 — 2026-12-04

English interface, MP4 / MOV export with sound, reference layer

## 0.1.0 — 2026-12-04

First version: capture, onion skin, playback, timeline, X-Sheet, audio, PNG export
