# SmartCrop

**Batch photo cropping with local face detection.** SmartCrop creates portrait and landscape crops for a whole folder of photos, then lets you review and export them in your browser.

[**Open SmartCrop**](https://nottoxel.github.io/SmartCrop/) · [Report an issue](https://github.com/NotToxel/SmartCrop/issues)

[![CI and GitHub Pages](https://github.com/NotToxel/SmartCrop/actions/workflows/pages.yml/badge.svg)](https://github.com/NotToxel/SmartCrop/actions/workflows/pages.yml)

![SmartCrop desktop interface](docs/assets/smartcrop-desktop.png)

## Use SmartCrop

Choose **Try sample photos** to see how the same picture fits a phone wallpaper and a widescreen display. Drag a crop or focus it and use the arrow keys to adjust it. Check **Kept** and **Skipped** before exporting. Filters only change the view, so export includes every kept crop.

The app runs in a recent desktop version of Chrome or Edge. Add photos or a folder, choose output sizes, review the proposed crops, adjust framing where needed, then export.

To make a standalone offline build, run `npm run build` and open the generated `SmartCrop.html` in a recent desktop version of Chrome or Edge. It includes the app, face model, image conversion runtime, and font in one file.

## Features

- Batch crop portrait and landscape formats from one queue, with orientation based routing or every enabled size on every photo.
- Detect faces locally to help keep people in frame. Adjust focus manually and review low confidence or missed detections.
- Review and edit results while a batch runs. Pause, resume, cancel, filter, and export kept crops.
- Export JPEG, PNG, or WebP with quality, watermark, border, and filename settings. Save to a folder where the browser supports it, or download a ZIP.
- Open common image formats through the browser and local WebAssembly decoders, including HEIC/HEIF and TIFF where supported by the bundled decoder.
- Keep photo processing in the browser. SmartCrop has no application server and does not upload photos.

## Output tools

Choose **Sizes** for presets including social posts, square crops, wallpapers, and A4. Each preset sets pixel dimensions. Orientation routing still uses the portrait and landscape slots. Use **Crop both** with one slot enabled to give every photo the same square crop.

Under **Output**, choose **Browser** for speed, **Lanczos** for detailed resampling, or **AI upscale** for enlargements. The AI model processes overlapping tiles at 3× and fits the result to the requested dimensions. It uses Lanczos for reductions. **Remove background** estimates a foreground mask. Choose PNG or WebP for transparency. JPEG fills the background with white. Check fine edges in **Preview output** before exporting a batch.

**Watermark** supports text, a BeReal profile link, or a local PNG, JPEG, or WebP logo. Choose a position or repeat the mark across the image. Uploaded logos are reduced to a maximum edge of 2048 pixels and cleared on reload.

## Privacy and limitations

Photo pixels and crop edits are processed on the device. Settings may be stored in browser local storage. The hosted page must be downloaded from GitHub Pages, and the app uses no analytics or photo upload service.

Face detection can miss faces or identify unrelated objects. Review important results. Very large images and some camera RAW variants may fail or exceed browser memory limits. ZIP exports have a 4 GB format limit, and practical browser limits can be lower. Canvas based exports do not preserve original image metadata.

The deployment workflow builds a static site; it does not run a load test or establish a service level for a particular visitor count. The standalone bundle is intentionally self-contained and is about 20 MB before transfer compression, so first load time depends on the user's connection and device.

## Development

Requirements: Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Useful commands:

```sh
npm test          # crop geometry and naming tests
npm run build     # type-check and create dist/index.html plus SmartCrop.html
node tests/enhance.mjs # offline AI, resize, and watermark checks
npm run smoke     # exercise the built release in Chrome with Playwright
npm run batch     # batch queue behavior with repeated JPEG inputs
npm run formats   # conversion and ZIP export; downloads a fixture unless HEIC_FIXTURE is set
npm run format    # format source and tests with Prettier
```

The production build embeds the face model, ONNX Runtime Web, and ImageMagick WebAssembly runtime. `dist/index.html` is the GitHub Pages artifact; `SmartCrop.html` is the portable offline release.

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

SmartCrop is distributed under the [Apache License 2.0](Apache-2.0.txt). Third party notices are embedded in the standalone HTML release. The detector uses [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet); image decoding uses [Magick WASM](https://github.com/dlemstra/magick-wasm); inference uses [ONNX Runtime Web](https://github.com/microsoft/onnxruntime). Sample photographs are from Unsplash and are covered by the [Unsplash License](https://unsplash.com/license).

The bundled Apache 2.0 models are [U²-Net small](https://github.com/xuebinqin/U-2-Net) from [rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) and [super-resolution-10](https://huggingface.co/onnxmodelzoo/super-resolution-10) from ONNX Model Zoo.

See [CONTRIBUTING.md](CONTRIBUTING.md) for changes and [SECURITY.md](SECURITY.md) for vulnerability reports.
