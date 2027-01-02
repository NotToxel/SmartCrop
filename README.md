# <img src="src/brand/favicon.svg" width="36" alt=""> Cropperoni

[Logo and icon ideas](docs/assets/pepperoni.png) · [More concepts](docs/assets/concepts.png)

**Crop photos with local face detection.** Cropperoni creates portrait and landscape crops for a whole folder of photos, then lets you review and export them in your browser.

[**Open Cropperoni**](https://nottoxel.github.io/Cropperoni/) · [Download standalone HTML](https://github.com/NotToxel/Cropperoni/releases/latest/download/Cropperoni.html) · [Report an issue](https://github.com/NotToxel/Cropperoni/issues)

[![CI and GitHub Pages](https://github.com/NotToxel/Cropperoni/actions/workflows/pages.yml/badge.svg)](https://github.com/NotToxel/Cropperoni/actions/workflows/pages.yml)

![Cropperoni desktop interface](docs/assets/cropperoni-desktop.png)

## Use Cropperoni

Choose **Try sample photos** to see how the same picture fits a phone wallpaper and a widescreen display. Drag a crop or focus it and use the arrow keys to adjust it. Check **Kept** and **Skipped** before exporting. Filters only change the view. Use **Export selected** to save a subset. [See the selection toolbar](docs/assets/selection.png).

Open **Help** or press F1 to try the interactive crop example, look up shortcuts or jump to the relevant controls. [See the Help screen](docs/assets/interactive-help.png).

The app runs in a recent desktop version of Chrome or Edge. Add photos or a folder, choose output sizes, review the proposed crops, adjust framing where needed, then export.

To make a standalone offline build, run `npm run build` and open the generated `Cropperoni.html` in a recent desktop version of Chrome or Edge. It includes the app, face model, image conversion runtime, and font in one file.

## Saving large collections

The export menu prioritizes **Save ZIP to disk**, then **Save to folder** if the ZIP picker is unavailable, for 500 or more kept crops. On devices reporting limited CPU or memory, the threshold is 100. Smaller selections keep the usual order. You can always choose a different supported method.

**Download ZIP** starts in memory and attempts to move the archive to browser-private storage at 32 MiB. Subsequent writes are grouped in roughly 4 MiB chunks. If storage cannot be opened, the archive stays in memory. A write failure cancels the download. Cropperoni requests deletion of the temporary archive on cancellation, on failure or one minute after starting the download. If the page closes early, a temporary copy may remain until the next large ZIP export after 24 hours or until you clear site data. Allow room for both the temporary archive and the download.

Cropperoni checks for missing watermark content and oversized crops before starting an export. Available space on a chosen drive cannot be measured reliably from the browser. Allow room for the completed files and any temporary writes.

**Save to folder** can resume the last interrupted folder export where browser storage is available. After a reload, add the same originals in the same order and restore your settings, logo and edits. Choose **Resume folder export** and select the same folder. Cropperoni checks each completed crop against its input, settings and saved bytes before continuing. It stops if a file is missing or changed. Starting a new folder export replaces the checkpoint. ZIP downloads cannot be resumed.

The checkpoint contains checksums, extensions and numeric suffixes in local browser storage. It contains no photo data, filenames or folder permissions. Completion clears it. Use the same browser and site or standalone file. Clearing site data removes recovery information.

## Quick Edit and framing

Choose **Try sample photos** for a library of 20 images. The website includes the starter mix and loads the other examples when you open the picker. The **Off-centre subjects** set selects five examples and checks AI subject framing for all photos. In **Framing**, enable **AI subject framing** to estimate the center of a foreground subject when no face qualifies. This uses the local U²-Net mask, with an image contrast fallback for scenery. It does not identify object categories. Dragging takes priority.

Open a photo with the expand icon. Choose a slot to customize dimensions and zoom. Enable **Custom crop** and drag a corner or edge. Turn off **Lock ratio** for free cropping, which sets the output dimensions from the selected source pixels. **Resize only** and **Background only** isolate those steps. **Preview output** includes all output effects. **Preview all** renders a contact sheet of kept crops, including ones hidden by filters. Pages show up to 30 crops with final names and dimensions. Click a preview to adjust the photo.

![Preview all with off-centre subjects](docs/assets/preview-all.png)

## Review and export

On a phone, use the bottom tabs to move between Photos, Sizes, Framing and Output. Open **Filters & view** for gallery controls. On desktop, hover over a photo’s upper-left corner to select it. On a touchscreen, tap the corner. If a card says a size is off, use **Edit sizes** to enable the matching slot or choose **Crop both** to use every enabled slot.

Turn on **Watermark** or **Border** for a live preview over the current crop. Use the arrows to review other kept crops. The design preview uses a thumbnail, or a sample when nothing is kept. Open a photo’s **Preview output** to check final processing and compression.

In **Rename files**, choose a pattern and insert fields at the cursor. Add literal text anywhere. A saved template remembers the pattern, counter, padding, case and spacing in this browser. Project text stays separate. Dates use the source file’s local modification time. Folder names depend on the browser supplying a relative path.

Export shows progress for the kept crops. For 20 or more crops, the progress window estimates throughput and time remaining after the first few saves. Canceling a ZIP discards it before download. Canceling a folder or individual export leaves previously written files or download requests in place. Check the browser’s Downloads view for transfer status.

For large JPEG exports, choose **Browser** resizing and **Save to folder** where available. This writes each result directly and avoids holding a ZIP until the download starts. Exports of at least 20 crops can process multiple JPEGs in the background. Cropperoni starts with up to four workers, adjusts concurrency using source dimensions, available hardware hints and page responsiveness, and can use up to six workers. Individual downloads use up to two workers and space browser requests at least 125 ms apart. Each worker handles both sizes together. This path supports JPEG originals up to 32 MP and JPEG outputs up to 5 MP each, including borders, text or image watermarks and optional metadata. Rotated and tiled watermarks work too. Other formats, larger sizes, background removal and other resize engines use the standard renderer.

## Features

- Crop portrait and landscape formats from one queue, with orientation based routing or every enabled size on every photo.
- Detect faces locally to help keep people in frame. Adjust focus manually and review low confidence or missed detections.
- Review and edit results while photos are processing. Pause, resume, cancel, filter, and export kept crops.
- Export JPEG, PNG, or WebP with quality, watermark, border, and filename settings. Save to a folder where the browser supports it, or download a ZIP.
- Open common image formats through the browser and local WebAssembly decoders, including HEIC/HEIF and TIFF where supported by the bundled decoder.
- Keep photo processing in the browser. Cropperoni has no application server and does not upload photos.

## Output tools

Press **F1** or choose **Help** for a short guide. Hover over a control for a short explanation. Type exact values beside any slider and press Enter or Tab to apply. Escape restores the previous value. Both slots start on **Custom**. Editing or swapping dimensions clears the preset name even if the new dimensions match a preset.

Choose **Sizes** for presets including social posts, square crops, wallpapers, and A4. Each menu shows six common sizes and Custom. Expand **More options** in the same column to see specialist sizes. Each preset sets pixel dimensions. The frame icon and ratio badge update when you edit a size. Browsers with customizable select support show proportions, dimensions and effect descriptions directly in the menus. Other browsers use standard menu text. Orientation routing still uses the portrait and landscape slots. Use **Crop both** with one slot enabled to give every photo the same square crop.

**Framing → Face scanning** starts on. Turn it off before import to skip the face detector. With scanning off, **AI subject framing** can work on every photo. With both on, it handles photos without a qualifying face. The progress bar counts eligible photos and lets you pause or resume. Turning face scanning back on reuses matching results and scans any remaining photos.

Open a [**fit** score](docs/assets/face-fit.png) to see which faces are fully inside, partly visible or outside. **Balanced** measures the percentage of total face area in the crop, giving smaller background faces less weight. For strict group shots choose **Sizes → Face cut protection → Face priority → Every face**. One completely missing face then gives 0%. In Quick Edit, use **Faces to include** to exclude unwanted detections from both sizes. Manual adjustments keep a crop unless you explicitly skip it.

Use the reset arrow beside a changed setting to restore its default. **Reset all** clears photo effects and restores the original settings. Manual crop edits have a separate reset in Framing.

Hover over a photo’s top-left icon or tab to it to reveal its checkbox. On touchscreens use the visible checkboxes. Selecting the first photo reveals the group effects toolbar at the bottom. Tap **Effects** on smaller screens. Click a photo for a single selection. Ctrl-click or Command-click toggles individual photos. Check or uncheck a box, hold Shift and hover over another photo to preview the range, then click to apply it. Blue dashed outlines add photos and orange outlines remove them. Ctrl+A or Command+A adds visible photos. Escape clears the selection. On a focused checkbox, use Space to toggle or Shift and the arrow keys to extend a range.

Open one photo or check several photos in the grid. Use **Photo resize** and **Photo background** to override the Output settings for both output sizes. **Reset effects** clears those choices.

**Sort by** changes gallery order, range selection, preview and export numbering. Choose date added, name, date modified, file size, resolution, width, height, file type or face count. Use the arrow to reverse the order. Date added follows import order.

**Export selected** includes only kept crops from selected photos, including those hidden by filters. The main **Export** button starts with all kept crops. Switch between **All photos** and **Selected** in the dialog before saving. Sequence numbers start at the configured value for each export.

Under **Output**, choose **Browser** for Canvas smoothing, **Pica** for Magic Kernel Sharp resampling, or **AI upscale** for enlargements. The AI model processes overlapping tiles at 3× and fits the result to the requested dimensions. Choose **2× crop** or **3× crop** to multiply the rounded source crop dimensions, or **Chosen resolution** to fit the selected target. The model always predicts at 3×. It uses Browser for reductions. Existing Lanczos preferences migrate to Pica. **Remove background** uses U²-Net for General or MediaPipe for People. Choose PNG or WebP for transparency. JPEG fills the background with white. Check fine edges in **Preview output** before exporting.

**Watermark** supports text or a local PNG, JPEG, or WebP logo. Choose a position or repeat the mark across the image. Uploaded logos are reduced to a maximum edge of 2048 pixels and cleared on reload.

**Preview output** reports the actual engine, encoded file size and original render time including queue time. An unchanged preview can be reused for export. Enable **Sharpen small inputs** to try improving masks when the source crop is under 160 pixels on its long side. It affects only segmentation. Compare the preview with the setting off before applying it to all photos.

See the [resize and cutout measurements](docs/benchmarks.md) for test results and limitations.

## Privacy and limitations

Photo pixels and crop edits are processed on the device. Settings may be stored in browser local storage. The hosted page must be downloaded from GitHub Pages, and the app uses no analytics or photo upload service.

Face detection can miss faces or identify unrelated objects. Review important results. Very large images and some camera RAW variants may fail or exceed browser memory limits. **Download ZIP** has a 4 GB limit and practical browser limits can be lower. Where available, **Save ZIP to disk** streams a ZIP64 archive directly to a file. Use a ZIP64-compatible extractor. By default, exports omit original metadata. Enable **Keep photo metadata** under Output to copy available EXIF capture and digitization times, time offsets, camera and lens names, author and copyright into JPEG, PNG and WebP. The original filesystem creation time cannot be set by a normal browser download. GPS, camera serials, thumbnails, orientation and proprietary tags are excluded. Preview output reports whether supported metadata was found.

The deployment workflow builds a static site; it does not run a load test or establish a service level for a particular visitor count. The standalone bundle is intentionally self-contained and is about 28 MB before transfer compression, so first load time depends on the user's connection and device.

## Development

Requirements: Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Useful commands:

```sh
npm test          # crop geometry and naming tests
npm run build     # type-check and create dist/index.html plus Cropperoni.html
node tests/editor.mjs # drag handles, toolbar, navigation and field insertion
node tests/offcentre.mjs # off-centre subject positions
node tests/watermark.mjs # logo cutout, color wheel and manual placement
node tests/metadata.mjs # EXIF capture time and privacy
node tests/quick.mjs # zoom, output scales, contact sheet and export
node tests/subjects.mjs # offline samples, framing and phone layout
node tests/design.mjs # mobile preview, saved naming template and PNG comparison
node tests/export.mjs # routing, cancellation and simulated folder writes
node tests/enhance.mjs # offline AI, resize, and watermark checks
node tests/site.mjs # hosted downloads, corrupted asset recovery and offline export
node tests/resume.mjs # verify completed files across reloads
node tests/disk.mjs # ZIP64 contents and storage errors
node tests/zip64.mjs # stream over 4 GiB of synthetic data to a counting sink
node tests/mobile-webkit.mjs # requires Playwright WebKit
node tests/startup.mjs # interrupted load, retry, invalid settings and offline sample import
node tests/limited.mjs # CPU throttling, low memory hint and unavailable scan workers
node tests/cancel-ai.mjs # cancel a stalled background removal and retry export
node tests/decorated-export.mjs # compare watermarks and borders across ZIP, folder, fallback and preview
node tests/jpeg-worker.mjs # compare JPEG encoding with the fallback path
node tests/scan-order.mjs # first visible photos when decodes finish out of order
node tests/individual.mjs # download pacing, file parity and cancellation
node tests/export-advice.mjs # recommendations on desktop and constrained devices
node tests/hires.mjs /path/to/photos # full export with 1,000 distinct JPEGs and Python Pillow
node tests/guide.mjs # interactive help at desktop and phone widths
node tests/order.mjs # gallery sorting and selection order
node tests/export-pool.mjs # ordered workers, cancellation, preview parity and mobile progress
node tests/selected-export.mjs # filtered selection and ZIP contents
node tests/controls.mjs # offline checks for manual values, presets and help
node tests/effects.mjs # selection, overrides and ZIP pixel checks
node tests/selection.mjs # keyboard and pointer selection
node tests/menus.mjs # aspect ratio previews and menu guidance
node tests/platform.mjs # simulated Mac and touch controls
npm run smoke     # exercise the built release in Chrome with Playwright
npm run batch     # batch queue behavior with repeated JPEG inputs
npm run formats   # conversion and ZIP export; downloads a fixture unless HEIC_FIXTURE is set
npm run format    # format source and tests with Prettier
```

Deploy the entire `dist/` directory to GitHub Pages. The hosted page loads same-origin processing tools as needed over HTTPS and checks the SHA-256 digest of each downloaded component. Models and runtimes are reused within the page. Use `Cropperoni.html` for fully offline use. It embeds the processing tools and all samples.

## GitHub Pages deployment

The workflow in [`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs the unit tests and production build on pull requests and pushes to `main`. A successful push to `main` deploys `dist/` to GitHub Pages. The workflow uses the GitHub Pages artifact and deployment environment, with only the permissions required to publish.

To enable deployment in a new repository:

1. Push this project to GitHub and use `main` as the default branch.
2. In **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**.
3. Merge or push a change to `main`, then check the **Actions** tab for the deployment URL.

The workflow also supports manual runs from **Actions → CI and GitHub Pages → Run workflow**. Pull requests run CI but do not publish the site.

## Project layout

- `src/crop.ts` — crop geometry, routing, face protection, and output naming.
- `src/scanner.ts`, `src/vision.worker.ts` — parallel local face detection.
- `src/convert.ts`, `src/convert.worker.ts` — image decoding and conversion.
- `src/media.ts` — file and folder input, previews, and export.
- `src/main.tsx`, `src/Settings.tsx` — review queue and settings interface.
- `vite.config.ts`, `package-release.mjs` — embedded runtime and standalone release build.
- `tests/` — geometry, browser, batch, and format checks.

## Credits and licenses

Cropperoni is distributed under the [Apache License 2.0](Apache-2.0.txt). Third party notices are embedded in the standalone HTML release. The detector uses [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet); image decoding uses [Magick WASM](https://github.com/dlemstra/magick-wasm); inference uses [ONNX Runtime Web](https://github.com/microsoft/onnxruntime). The starter and off-centre photographs are from Unsplash and are covered by the [Unsplash License](https://unsplash.com/license). The [additional sample credits](src/samples/credits.txt) identify the ten scikit-image examples.

[Pica](https://github.com/nodeca/pica) provides Magic Kernel Sharp. The bundled Apache 2.0 models include [MediaPipe Selfie Segmentation](https://huggingface.co/onnx-community/mediapipe_selfie_segmentation), [U²-Net small](https://github.com/xuebinqin/U-2-Net) from [rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) and [super-resolution-10](https://huggingface.co/onnxmodelzoo/super-resolution-10) from ONNX Model Zoo.

See [CONTRIBUTING.md](CONTRIBUTING.md) for changes and [SECURITY.md](SECURITY.md) for vulnerability reports.
