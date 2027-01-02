# Resize and background removal measurements

Use **Browser** for fast resizing. Try **Pica** for detailed enlargements. Compare **AI upscale** on individual pictures when extra detail is worth the wait. Preview output displays the actual engine, encoded size and elapsed time.

## Resize results

| Resize | Engine | Median time | Mean PNG | Mean PSNR |
| --- | --- | ---: | ---: | ---: |
| About 3× | Browser | 31 ms | 1,050 kB | 29.48 dB |
| About 3× | Pica | 63 ms | 1,150 kB | 30.30 dB |
| About 3× | AI upscale | 818 ms | 1,312 kB | 30.32 dB |
| Half size | Browser | 37 ms | 376 kB | 38.18 dB |
| Half size | Pica | 52 ms | 399 kB | 36.09 dB |
| Half size | AI upscale using Browser | 33 ms | 376 kB | 38.18 dB |

Browser uses Canvas 2D with high-quality smoothing. The underlying sampling algorithm depends on the browser. Pica uses Magic Kernel Sharp 2013, a resampling filter with edge enhancement. AI upscale runs a 3× luminance model on overlapping tiles, preserves interpolated color and alpha, then fits the requested output. For reductions it uses Browser. The model can add textures. On Portrait, Pica scored 40.21 dB and AI scored 39.62 dB.

The [current renderer comparison](comparison.csv) uses the same photos as the [earlier benchmark](measurements.csv). The previous ImageMagick Lanczos path scored 30.14 dB at 132 ms on the enlargement task. It was replaced by Pica. Timings vary between runs and the former path included an intermediate PNG conversion.

The four bundled JPEGs were decoded and encoded as PNG inputs. For the enlargement test, Canvas reduced both dimensions to roughly a third before each engine reconstructed the original dimensions. For the reduction test the reference averages 2 × 2 RGB blocks, cropping any unmatched last row or column. A higher peak signal-to-noise ratio (PSNR) means closer agreement with that particular reference. The reduction reference favors averaging and does not measure perceived sharpness. Compare scores within each task. Each time is the median across photos of three timed renders per photo after one warmup. Sizes use decimal kB.

## People versus General

We compared eight labeled human photos from the GrabCut set at two resolutions in the app. The People option uses the [462 kB MediaPipe selfie model](https://huggingface.co/onnx-community/mediapipe_selfie_segmentation) at 256 × 256. The General option uses 4.6 MB U²-Net small. A third candidate, [PP-HumanSeg](https://github.com/opencv/opencv_zoo/tree/main/models/human_segmentation_pphumanseg), needs 6.2 MB and was tested separately.

| Input | Model | Mean IoU ↑ | Mean edge error ↓ | Median time |
| --- | --- | ---: | ---: | ---: |
| Native | General | 77.01% | 8.90% | 1,307 ms |
| Native | People | 75.61% | 13.10% | 41 ms |
| 96 px | General | 76.45% | 23.10% | 1,251 ms |
| 96 px | People | 74.20% | 17.28% | 34 ms |

People was much faster with better low-resolution edge scores, while General retained better mean subject overlap. Treat these as samples. An image can include multiple people but label only one foreground subject. Model initialization adds latency on first use.

The [separate prototype run](alternatives.csv) put PP-HumanSeg at 75.99% native and 70.50% low-resolution overlap. Its 96 px edge error was 22.22%. We left it out of the bundle. That run used a different decode path and ran the models outside the production worker.

## General background removal

The general U²-Net small model runs once at 320 × 320 in ONNX Runtime Web. The mask is scaled to the output. Optional sharpening modifies the model input for crops below 160 pixels on the long side. It leaves the photo colors alone.

| Input | Mean IoU ↑ | Mean edge error ↓ | Median time |
| --- | ---: | ---: | ---: |
| Native | 76.97% | 12.07% | 1,198 ms |
| 96 px long side | 69.45% | 26.29% | 1,107 ms |
| 96 px with sharpening | 70.87% | 23.33% | 1,133 ms |
| Faded | 78.49% | 13.66% | 1,173 ms |

These are 30 [GrabCut reference pairs](https://github.com/qq456cvb/GrabCut/tree/ee196cbc43cd6439cfcf03ec8d98fc96f3babda5/GrabCut) tested in four conditions. Each render uses Browser resizing and PNG output at the original dimensions. The 96 px versions preserve aspect ratio. Faded inputs overlay 75% opaque mid-gray at native size to simulate weak contrast. This is a controlled stress test, with limited coverage of fine hair, true high-resolution inputs and transparent subjects.

Mean intersection over union (IoU) compares the overlap of predicted and labeled foreground to their union. Edge error is the mean misclassification rate near labeled boundaries. A pixel counts as near a boundary if the reference label differs five pixels away in any cardinal direction. Both metrics exclude ambiguous gray labels and classify output alpha of 128 or higher as foreground. Each picture has equal weight.

**Check individual results.** On the 96 px inputs, sharpening raised overlap on bool from 5.31% to 63.03% but dropped person4 from 75.95% to 40.39%. Thin scissors reached just 3.44% at native size, while the fuzzy teddy scored 97.84%. This is why sharpening starts off. A trial of color-guided smoothing raised mean native edge error from 12.07% to 12.64%. Contrast stretching lowered mean faded IoU from 78.49% to 74.86%. Neither trial is enabled in the app.

The first cutout includes model startup. Reopening the same preview or exporting the same crop can reuse the encoded image. The benchmark checks object identity for immediate reuse. This skips inference and encoding. Saving and ZIP creation still take time.

## Reproduction

Run with Node 24, the project dependencies and Chrome installed.

```sh
node tests/benchmark.mjs
node tests/report.mjs node_modules/.cache/cropperoni/results.json measurements.csv
```

For the app comparison set PEOPLE_ONLY=1 and MODES=native,96px in the environment before running the benchmark. To rerun the standalone alternatives test use ALTERNATIVES=1 instead. That mode downloads PP-HumanSeg and verifies the model checksum.

The first command downloads public reference images to the local dependency cache. A temporary Vite build runs the app renderer in offline headless Chrome. The recorded run used Chrome 159 on Windows. Timings include decode, processing and PNG encoding. Other local work overlapped some timings, so use them as indicative figures. The [per-photo CSV](measurements.csv) records timings in milliseconds, encoded bytes, PSNR in dB, percentages, cache lookup time, and false positive and false negative pixel counts. The plus sign denotes sharpening.

## Large-batch check for v1.2.0

Run `npm run batch` after building. This local headless Chrome test loads 1,000 files by repeating five JPEGs with distinct filenames. It measures scanning and checks pausing, editing, resuming, scrolling and reopening previews. The scan times exclude the deliberate pause. This is a queue test with ordinary JPEGs. A full-resolution export of 1,000 files, RAW decoding and a full AI cutout batch have different resource requirements.

| Measurement | Before preview changes | After, isolated run |
| --- | ---: | ---: |
| Scan time | 16.4 s | 15.8 s |
| Live object URL payload | 54 MB | 26 MB |
| Retained main JS heap after collection | 33 MB | 33 MB |
| 95th percentile interval for a 50 ms timer | 59 ms | 58 ms |
| Next, mean of five two-crop previews | 113 ms | 107 ms |
| Previous, mean of five revisits | 126 ms | 30 ms |
| HTTP requests during local processing | 0 | 0 |

An additional run during other work took 18.9 seconds. Scan time varies with system load. The clearest changes were smaller thumbnails and faster revisits. Object URL payload measures encoded blobs. Neither it nor the JS heap figure measures total browser memory, worker heaps, decoded images or GPU allocations.

Batches of 250 or more use 480 px thumbnails. The original file remains the source for rendering. Recent encoded previews are retained up to 24 entries or 32 MiB. Preview all renders the current page of up to 30 crops at a time.


## 1,000 distinct photos and 2,000 exports in v1.3.0 development

The test used 1,000 [Flickr2K photos](https://huggingface.co/datasets/yangtao9009/Flickr2K) at native dimensions, encoded as quality 95 JPEGs with 4:4:4 sampling. Source files totaled 1,437,184,929 bytes. Each long edge was at least 1,920 px. Images ranged from 1.96 to 4.16 megapixels with a mean of 2.81 MP. The test rejects duplicate file hashes and identical decoded 64 × 64 thumbnails. Similar compositions can still occur.

Offline Chrome 159.0.8154.113 on Windows scanned the files with face detection enabled. Both minimum fit thresholds were set to zero so every photo would produce both sizes. The test downloaded a real ZIP with 1,000 portrait crops at 1080 × 2340 and 1,000 landscape crops at 1920 × 1080. It used Browser resizing and JPEG quality 90. AI upscale, subject framing, background removal, metadata and decorations were off.

| Measure | v1.2.0 | v1.3.0-dev.0 |
| --- | ---: | ---: |
| First gallery card | 1.24 s | 1.27 s |
| Scan including first card | 22.03 s | 25.22 s |
| Export through completed ZIP download | 213.50 s | 133.50 s |
| Scan plus export | 235.53 s | 158.72 s |
| HTML image decode calls | 2,000 | 1,000 |
| 95th percentile interval of a 50 ms timer during export | 86 ms | 71 ms |
| Longest timer interval during export | 228 ms | 225 ms |
| Retained main JS heap after export and garbage collection | 33 MB | 33 MB |
| HTTP requests during processing | 0 | 0 |

Export time fell by 37.5% in these two runs. Scanning took 3.20 seconds longer. Each build was measured once and other UI tests overlapped part of the baseline export. Treat the timing difference as indicative. The timer samples main thread responsiveness. The heap excludes browser processes, workers, graphics allocations, decoded photos and ZIP blobs. These results cover 2K JPEGs. Large camera originals, RAW images and AI processing require separate measurements.

Both downloads were 1,050,779,862 bytes. The verifier checked every expected filename, ZIP entry CRC, image format and dimensions. Both runs produced the same SHA-256 over concatenated JPEG payloads in archive order, `63951ac5ea3c1db607b8c07c56f767548db1532d85bde486c7c2db332a46aab2`. ZIP timestamps may differ.

Run `node tests/hires.mjs /path/to/photos Cropperoni.html 1000` with Python and Pillow installed. Use simple, unique JPEG filenames and a local build. The test excludes fixture preparation and verification from the timings. Playwright discards the download when the browser closes.

The development build shares decoding between consecutive Browser crops of the same photo on devices with at least four logical cores when the combined output is at most eight million pixels and background removal is off. For exports of at least 20 crops, a worker encodes JPEGs up to five million output pixels each. Drawing stays on the same canvas path as Preview output. A trial that moved drawing to an offscreen canvas changed pixel values, so it was discarded.

## Scan follow-up on desktop

The single-run gap above did not repeat consistently. We ran three standalone builds offline in Chrome 159.0.8154.113 on Windows (Core i5-12600KF, 16 logical processors, 32 GB RAM). Each build scanned the same files twice, reversing build order on the second pass. For this comparison the 2K files were 2,040-pixel long-edge derivatives of the new camera-size collection. The 250-photo test used camera-size JPEGs. Some background fixture preparation overlapped that test.

| Files | Build | Pass 1 | Pass 2 | Mean | Highest renderer working set |
| --- | --- | ---: | ---: | ---: | ---: |
| 1,000 at 2K | v1.2.0 | 22.04 s | 19.96 s | 21.00 s | 963 MB |
| 1,000 at 2K | Earlier v1.3 development | 23.15 s | 18.97 s | 21.06 s | 989 MB |
| 1,000 at 2K | Optimized | 14.45 s | 13.82 s | 14.13 s | 1,601 MB |
| 250 at 12–24 MP | v1.2.0 | 25.87 s | 20.29 s | 23.08 s | 1,877 MB |
| 250 at 12–24 MP | Earlier v1.3 development | 30.71 s | 21.55 s | 26.13 s | 1,893 MB |
| 250 at 12–24 MP | Optimized | 18.97 s | 13.15 s | 16.06 s | 2,469 MB |

The 2K runs returned identical detection coordinates and scores across builds (1,600 detections, digest prefix `e71d2e769e9ff42d`). The camera-size runs also matched (257 detections, `4153fa9b93f74e4a`). First card time averaged 0.76 s versus 1.26 s for the earlier development build at 2K. With large originals the first card took longer, 2.11 s versus 1.53 s. Image decoding accounted for about 70% of summed decode and worker durations for originals and about 30% for 2K. Durations overlap across workers.

The new scanner unpacks model bytes directly into typed arrays and allows up to eight workers for runs of at least 64 JPEGs of up to 16 MiB each. Extra workers require a primary pointer that is not coarse, at least 12 reported logical processors and at least 16 GB reported device memory. Other devices retain the four-worker cap. The working set measures a single renderer peak on Windows. Total browser memory can be higher.

Run `node tests/profile-scan.mjs DIR COUNT 2 release.html before.html optimized.html` to repeat the comparison.

## Full export of 1,000 distinct 12–24 megapixel originals

The v1.3 development build imported 2,857,109,407 bytes of native-dimension JPEGs from the [Unsplash Lite collection](https://huggingface.co/datasets/1aurent/unsplash-lite). The verifier checked unique file hashes and excluded identical decoded 64 × 64 thumbnails. The range was 12,000,000 to 24,000,000 pixels, with a mean of 19.05 MP and a median of 19.61 MP. The photos are excluded from the repository.

Chrome ran offline with face scanning on, both minimum fit values at zero and AI subject framing off. Browser resizing and quality 90 produced 1,000 portraits at 1080 × 2340 and 1,000 landscapes at 1920 × 1080. Other browser regression tests overlapped part of the export. These timings describe one run on the desktop above.

| Stage | Elapsed | 50 ms timer p95 | Longest interval | Main JS heap after GC |
| --- | ---: | ---: | ---: | ---: |
| Import and scan | 54.58 s | 63 ms | 354 ms | 32 MB |
| Export through ZIP download | 511.02 s | 262 ms | 734 ms | 33 MB |

The first card appeared at 1.79 s. Total processing took 9 min 26 s. Export accounted for about 90% of the time and showed the largest main-thread delays. The heap excludes native buffers, workers, images and ZIP storage. The renderer peak working set observed during the run was about 2.47 GB.

Chrome decoded the originals 1,000 times during export. The downloaded ZIP contained 917,335,094 bytes. All 2,000 filenames, CRCs, JPEG formats and dimensions passed verification. There were no HTTP requests or page errors. The input digest was `92c0c61b614611b0c8511b180b19e4a025005c236b3c93a478858afc7d9cd42d` and the combined JPEG payload SHA-256 was `63271c8929b1881bb8475b5e89402408d1e6f5163e5567c18bba20b97ed44bb6`.

Run `node tests/hires.mjs DIR Cropperoni.html 1000 12 24` to enforce these pixel bounds. The source directory needs at least 1,000 distinct qualifying files.

With **Face scanning** off and AI framing off, a second import of the identical 1,000 sources took 40.79 s (13.79 s or 25% faster). The first card appeared after 1.29 s, peak renderer working set was 1,802 MB, and all 1,000 thumbnails were produced with zero detections. This was a separate scan-only run using the profiling harness. The browser still decodes all 19.05 billion pixels. Set the environment variable `SKIP_FACES=1` for `node tests/profile-scan.mjs DIR 1000 1 Cropperoni.html` to measure this mode.

## Export worker comparison

The starting point was commit `3a47b11` on the v1.3 development branch. A Windows desktop with a Core i5-12600KF and 32 GB RAM ran standalone builds in offline Chrome 159.0.8154.113. We prepared a new collection of 1,000 native-size JPEGs from Unsplash Lite and verified the same ordered input digest for both builds. Original files ranged from 12 to 24 MP with a mean of 19.00 MP and a median of 19.50 MP. Each build produced 1,000 portraits at 1080 × 2340 and 1,000 landscapes at 1920 × 1080 using Browser resizing and JPEG quality 90. Face scanning was enabled with both minimum fit thresholds at zero. AI framing, effects and metadata were disabled.

### What slowed export down

The starting build decoded an HTML image, drew two canvases on the page, then handed snapshots to a worker for JPEG encoding. In the full run the page spent 208.95 s awaiting 1,000 image decodes and 253.18 s awaiting 2,000 canvas snapshots. These are summed API durations. Calls can overlap and canvas snapshots include deferred drawing work.

Each new worker reads a file, decodes once, draws one size at a time and returns encoded JPEGs. The writer keeps the original order and releases the workers on cancellation. Only the progress meter subscribes to changes during export. A ZIP still retains encoded files until download. Saving directly to a folder avoids that archive overhead.

### Worker trials on the first 60 photos

| Configuration | 120 crops | 50 ms timer p95 | Peak renderer | Peak summed Chrome working sets |
| --- | ---: | ---: | ---: | ---: |
| Starting build | 32.09 s | 231 ms | 1,358 MB | 2,172 MB |
| Four workers, default canvas | 7.68 s | 62 ms | 2,310 MB | 3,882 MB |
| Three workers, readback hint | 7.85 s | 61 ms | 1,325 MB | 1,758 MB |
| Four workers, readback hint | 6.27 s | 60 ms | 1,511 MB | 1,895 MB |

The readback hint is the canvas setting `willReadFrequently`. The three- and four-worker trials with that hint returned identical JPEG payload digests. Four workers are reserved for desktops reporting at least 16 GB memory and 12 logical cores with a non-coarse primary pointer. Other devices use one or two. The trials overlapped fixture downloads.

### Pixel comparison

The browser's canvas drawing backend affects resampling. The new JPEGs can differ from previous builds at the same quality setting. We compared decoded RGB values for 32 outputs from the first 16 photos. Mean absolute difference averaged 1.11 levels on a 0–255 scale, with median PSNR of 45.19 dB. The largest change was a noisy star field at 7.26 levels and 27.18 dB. On that crop, mean absolute difference from a Pillow Lanczos reference fell from 6.89 to 4.80 levels. This check measures differences between renderers and does not establish a general quality ranking. The preview, worker and fallback use the same drawing routine. The automated preview test compares exact JPEG bytes.

### Results for 1,000 originals

| Metric | Starting build | Optimized build |
| --- | ---: | ---: |
| Import and face scan | 56.35 s | 73.76 s |
| ZIP export through completed download | 544.92 s | 136.35 s |
| Scan plus export | 601.26 s | 210.11 s |
| Export throughput | 3.67 crops/s | 14.67 crops/s |
| Export 50 ms timer, 95th percentile | 261 ms | 62 ms |
| Longest export timer interval | 825 ms | 186 ms |
| Peak sampled Chrome working sets, summed | 3,195 MB | 2,770 MB |
| Peak sampled renderer working sets | 1,476 MB | 1,607 MB |
| Main JS heap after export and garbage collection | 33 MB | 33 MB |
| ZIP bytes | 917,401,806 | 927,550,223 |
| Verified JPEG entries | 2,000 | 2,000 |

Export took 75% less time and scan plus export took 65% less time. The optimized run spent an extra 17.42 s scanning. The scanner was unchanged. These are single runs at different times on a shared machine, so system load may affect the comparison. The 50 ms timer samples main-thread responsiveness without measuring actual input latency.

Chrome working sets were sampled during export at roughly 250 ms plus collection overhead using the Chrome processes present after scanning. The sum can double-count shared pages and miss short peaks or processes launched later. The sampled sum fell 13.3% while renderer memory rose 8.9%. Parallel workers hold more decoded images in the renderer at once. A three-worker trial used less memory on the smaller set, with slower throughput. The desktop configuration favors four workers on capable devices. The new ZIP grew by 1.1% at unchanged quality.

Each download passed checks for all filenames, CRCs, JPEG formats and dimensions. Both runs completed offline with no page errors. The input digest was `bc1e35f4bbaf77ef84aef5650bbbbbf05183075e9dad366efe5174dbd3865f71`. JPEG payload digests were `655ce10c7de5ea89252f87871ee2aa9049688a8d06e1e125622ffe86404a4f7f` and `6e2942fc7989cbd9d8b51fdba6b471f52bf176474c0ae4c5954692dd2aa3dea5`, respectively.

Run `node tests/hires.mjs DIR BUILD.html 1000 12 24` for each build with the same source directory, Chrome, Python and Pillow. The Windows sampler runs hidden. File verification and fixture preparation are outside the timed stages. Set `KEEP_ZIP` to a separate destination path per build to retain downloads for pixel comparison. The full optimized run used the build at `a94a7f6`. A subsequent small-export change shares in-flight decodes between simultaneous requests for the same file.
The final 60-photo rerun after that change took 7.88 s and verified all 120 outputs with the same JPEG payload digest as both earlier readback trials.

## Investigating the 56 to 74 second scan difference

The export comparison measured import and scanning once per build. The scanner, face detector, and concurrency rules were unchanged between those revisions. To isolate the difference, we rebuilt the pre-export revision (`3a47b11`), used the previous standalone build (`233172b`), and tested the new shared detector queue (`25dadf0`). Each run starts in a fresh offline Chrome page. Timings include file selection, image decode, model startup, scanning, thumbnail generation and gallery updates. They exclude page load and preparation of source files. These runs stop after scanning.

### Scheduling trials

On 96 native JPEGs, raising the number of independent detectors from eight to twelve changed mean scan time from 5.93 to 5.73 seconds but raised peak renderer working set from 2,396 to 3,257 MB. In another trial, moving JPEG decoding into the detector workers improved mean throughput on 96 files but delayed the first visible result. We also tried reduced-resolution decoding on a small subset. It changed input pixels, so the optimized scanner keeps full-resolution decoding.

The new queue lets the next JPEG decode while the first available worker checks the previous photo. On the test desktop, up to 12 photos can be in progress with four detectors for large originals. A 128-file pilot averaged 6.23 s with that configuration against 8.30 s previously. Pilot runs overlapped fixture preparation. We reserved the full comparisons for after the downloads and regression tests finished.

On devices with a coarse primary pointer, fewer than 12 logical processors, or less than 16 GB of reported memory (including an unavailable value), at most four photos can be in progress. Higher limits also require at least 64 JPEGs with each file no larger than 16 MiB. Only devices with 16 or more logical processors and at least 32 GB of reported memory qualify for 12 simultaneous photos. Smaller images under 8 MP can use additional detector workers. When scanning is enabled for a large eligible collection, the model starts loading alongside the first decodes. Workers release the full-size bitmap after drawing the thumbnail and before JPEG encoding.

### Reproduction

Set `CHECK_PARITY=1` and run `node tests/profile-scan.mjs DIR 1000 2 pre-export.html current.html optimized.html`. The second round reverses the build order. The harness checks face arrays keyed by filename, total pixels, decoded file count, total thumbnail bytes, page errors and import issues. The face digest covers bounding boxes and confidence scores. Total thumbnail bytes alone do not prove pixel equality. Renderer memory is the largest Windows peak working set among Chrome renderer processes. Stage measurements are summed per-call durations across concurrent jobs. Their percentages describe the measured stages and cannot be added to wall time.

### Results on the same 1,000 originals

The input digest matched the export comparison (`bc1e35f4bbaf77ef84aef5650bbbbbf05183075e9dad366efe5174dbd3865f71`). All 1,000 files had distinct SHA-256 hashes and distinct decoded 64 × 64 thumbnail hashes. The JPEGs spanned 12–24 MP and totaled 18,995,954,952 pixels. We used Auto detection, both crop sizes and the default 60% confidence threshold on the same 32 GB Windows desktop with Chrome 159.0.8154.113. AI subject framing was off.

| Build | Round 1 | Round 2 | Mean | Mean first card | Highest renderer peak |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pre-export changes | 54.26 s | 67.99 s | 61.13 s | 1.60 s | 2,514 MB |
| Previous build | 53.26 s | 66.02 s | 59.64 s | 1.88 s | 2,537 MB |
| Shared detector queue | 47.48 s | 51.44 s | 49.46 s | 1.76 s | 2,491 MB |

The previous build was slightly faster than the pre-export build in both rounds. Both were about 13 seconds slower in the second round. This is consistent with varying system conditions. There is insufficient evidence to attribute the earlier 73.76 s result to a specific cause. The observed improvement against the previous build averaged 10.18 seconds (17.1%). Treat two passes per build as indicative.

The previous build spent 70.4% of measured stage time decoding, 27.0% on detection and preprocessing, and 1.8% rendering and encoding thumbnails. The remainder was worker messaging and scheduling. Mean aggregate Chrome CPU time was nearly unchanged (397 versus 398 CPU seconds). Whole-machine CPU utilization averaged 92.5% during the previous build's runs and 97.5% with the new queue. The speedup comes with higher concurrent CPU demand. First card time measures insertion into the DOM. The renderer peak excludes other browser processes.

All six scans reported 1,690 raw face candidates and 232 extra detection passes per run. Every filename, detection score and bounding box matched across builds (digest prefix `f8c43d6ce315df1b`). Each run created 22,892,230 bytes of thumbnails. No input errors or page exceptions were recorded.

### Follow-up under higher system load

The final build (`2428188`) also skips empty progress updates when decodes finish out of order. A separate regression test holds the first and last decodes to verify that the first two photos appear in order without waiting for the third.

| Additional pass in run order | CPU busy in preceding second | Mean machine CPU busy | Chrome CPU seconds | Wall time | Renderer peak |
| --- | ---: | ---: | ---: | ---: | ---: |
| Final build | 69% | 99% | 412.58 | 74.24 s | 2,415 MB |
| Previous build | 86% | 96% | 397.86 | 66.87 s | 2,519 MB |
| Final build | 77% | 100% | 398.52 | 64.98 s | 2,410 MB |

These three subsequent checks on the same 1,000 inputs also matched the original detections and thumbnail byte count. The six earlier passes started with 23–48% whole-machine CPU utilization. In the slowest final check, Chrome averaged about 5.6 CPU cores of work (412.58 CPU seconds divided by 74.24 wall seconds), compared with about eight during the faster queue trials. This is evidence of less CPU time available per second under contention. The preceding second includes browser startup activity and does not measure competing processes in isolation. Workload varied between runs, so the measurements cannot establish a single cause for the original 74-second scan or guarantee a fixed reduction. In the last consecutive pair the gain was 1.89 s (2.8%).

## JPEG export with watermarks and borders (v1.4.0 development)

With v1.3.0, enabling either decoration moved the crop and drawing work back to the page. In `6fab19d`, each worker decodes the original once, draws both sizes with the same decoration code as the preview, then encodes both JPEGs. Each worker receives the style once per export and reuses its decoded logo.

### Matched comparison on 100 originals

Each row compares the same first 100 originals and 200 outputs in offline Chrome 159.0.8154.113. Times start at Download ZIP and end when the download is complete. Scanning and subsequent verification are excluded. The timer column measures the 95th percentile interval of a 50 ms timer on the page during export.

| Watermark with 32 px border | v1.3.0 | v1.4.0 dev | Speedup | Timer p95, old → new | Renderer peak, old → new |
| --- | ---: | ---: | ---: | ---: | ---: |
| Text | 41.81 s | 9.13 s | 4.58× | 224 → 56 ms | 1,498 → 1,435 MB |
| Transparent PNG | 39.21 s | 9.11 s | 4.30× | 208 → 54 ms | 1,507 → 1,542 MB |

These are single runs during fixture preparation. Load and timing can vary. Peak renderer working set rose slightly for the logo. ZIPs grew by about 0.7% with the switch to the same offscreen renderer used for plain JPEG exports. The new build does not guarantee byte identity with v1.3.0.

### Full-size validation

The 1,000 Unsplash Lite originals match the ordered input digest above. Each file has a distinct SHA-256 and decoded 64 × 64 thumbnail. Inputs range from 12 to 24 MP (mean 19 MP). Each run uses a fresh offline browser, Browser resizing, JPEG quality 90, portrait 1080 × 2340 and landscape 1920 × 1080. The bottom-right watermark is either text or a 600 × 200 transparent PNG. Both runs include a 32 px border. Face scanning is on, both minimum fit thresholds are zero and metadata is off.

```powershell
$env:DECORATION = 'text,logo'
$env:CHECK_POOL = '1'
node tests/hires.mjs C:/path/to/photos Cropperoni.html 1000 12 24
```

| Watermark with border | Scan | ZIP export | Crops/s | ZIP size | Timer p95 / max | Renderer peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Text | 41.76 s | 104.25 s | 19.18 | 881.1 MB | 59 / 173 ms | 1,553 MB |
| Transparent PNG | 45.12 s | 101.33 s | 19.74 | 869.6 MB | 59 / 203 ms | 1,584 MB |

Each run completed 1,000 worker jobs with 2,000 JPEG results, four style transfers and no page fallback. The main JavaScript heap after garbage collection was 33 MB in both cases. Renderer peaks are sampled working sets, excluding other Chrome processes. These two full runs measure the development build only.

Across both archives, all 4,000 entries passed CRC, filename, JPEG format and dimension checks. The test also sampled the border at the midpoint of each side and counted watermark-colored pixels in the expected region of each crop. These checks confirm placement and presence at sample points. They do not measure perceptual quality.

## Comparing decorated export destinations

Build the standalone file and run the following in PowerShell on Windows with Chrome, Python and Pillow installed. The source directory should contain at least 1,000 distinct 12–24 MP JPEGs. This test makes 16,000 crops, including 4,000 individual browser downloads. Playwright removes its scratch files when each browser closes.

```powershell
$env:METHODS = 'zip,disk,folder,files'
$env:DECORATION = 'text,logo'
$env:CHECK_POOL = '1'
node tests/hires.mjs C:/path/to/photos Cropperoni.html 1000 12 24
```

Each method gets a fresh offline Chrome session for text and another for a transparent PNG. The same 32 px border and two output sizes apply throughout. The harness serves the standalone file from an intercepted loopback URL so Chrome provides an isolated origin. The save pickers return handles in Chrome’s origin-private file system (OPFS). The application writes and closes real streams. Folder writes include recovery checksums. OPFS performance and quotas may differ from those of a user-selected drive. Regular ZIP and individual files go through Chrome’s download manager. The test browser permits multiple downloads automatically.

The export clock starts at the destination button and ends after the app reports success and all applicable Playwright download paths resolve. Import, face detection, manual picker time and verification are excluded. The direct ZIP is copied out of OPFS only after measurement. Both ZIPs undergo CRC, dimension, filename and decoration checks. All four methods must produce identical sorted lists of output names, byte sizes and SHA-256 digests for each decoration.

The Windows sampler takes a baseline before the click, then samples roughly every 250 ms. Working set is resident memory. Summed working sets can count shared pages more than once. Private bytes measure committed private memory and can include nonresident pages. Both Chrome totals cover processes identified immediately before export. Short peaks or later processes may be missed. All MB values use 1,000,000 bytes. The timer p95 is the 95th percentile interval of a 50 ms page timer. Higher values suggest longer gaps in main-thread responsiveness.

### Results on 1,000 unique 12–24 MP originals

The [full measurements](export-methods.json) cover v1.4.0 development build `3793c70` on Windows, Chrome 159.0.8154.113, Core i5-12600KF. Both passes used the same ordered 3,125,631,437 bytes of native Unsplash Lite JPEGs. Mean resolution was 19.00 MP and median resolution was 19.54 MP. Every input had a distinct SHA-256 and a distinct decoded 64 × 64 thumbnail. The digest differs from the earlier collection, so only compare runs within this study.

Each run encoded 1,000 portraits at 1080 × 2340 and 1,000 landscapes at 1920 × 1080 using Browser resizing and JPEG quality 90. Face scanning was on with a zero fit threshold. Metadata and background removal were off. The bottom-right watermark was either text or a transparent 600 × 200 PNG logo. Every crop had a 32 px border. There was one run per combination in each profile. Import and scan times ranged from 40.6 to 61.8 seconds, indicating variation in system load. Small time differences do not establish a consistent speed ranking.

#### Disk-backed verification

For the second pass, set `$env:DISK_PROFILE = '1'` and `$env:METHODS = 'folder,disk,zip'` before running the same command. The test uses a fresh temporary Chrome profile for each run and checks the total size of the backing files in Chrome's storage directory for folder and ZIP64 exports. These are browser-managed files. A native folder on another drive may perform differently. The bulk methods ran in reverse order from the first pass.

| Destination | Mark | Export (s) | Crops/s | Chrome peak (MB) | Renderer peak (MB) | Private peak (MB) | Timer p95 / max (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Save to folder | text | 110.99 | 18.02 | 2,070 | 1,603 | 1,308 | 57 / 117 |
| Save to folder | logo | 128.87 | 15.52 | 2,099 | 1,569 | 1,392 | 58 / 158 |
| Save ZIP to disk | text | 119.11 | 16.79 | 2,070 | 1,612 | 1,319 | 59 / 113 |
| Save ZIP to disk | logo | 116.59 | 17.15 | 2,137 | 1,681 | 1,346 | 59 / 118 |
| Download ZIP | text | 127.83 | 15.65 | 2,872 | 1,594 | 2,200 | 61 / 247 |
| Download ZIP | logo | 139.55 | 14.33 | 2,816 | 1,556 | 2,092 | 61 / 308 |

#### First pass with isolated browser storage

The first pass used Playwright's default off-the-record contexts. OPFS writes in this setup had much higher browser memory usage than the disk-backed profile. For a typical folder or ZIP64 save, use the disk-backed measurements above. Individual downloads bypass OPFS and were measured in this first pass only.

| Destination | Mark | Export (s) | Crops/s | Chrome peak (MB) | Renderer peak (MB) | Private peak (MB) | Timer p95 / max (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Download ZIP | text | 112.33 | 17.81 | 2,874 | 1,622 | 2,144 | 60 / 327 |
| Download ZIP | logo | 112.50 | 17.78 | 2,878 | 1,637 | 2,154 | 60 / 274 |
| Save ZIP to disk | text | 110.48 | 18.10 | 2,963 | 1,724 | 2,491 | 59 / 104 |
| Save ZIP to disk | logo | 108.27 | 18.47 | 2,925 | 1,596 | 2,581 | 60 / 150 |
| Save to folder | text | 118.57 | 16.87 | 2,924 | 1,600 | 2,576 | 59 / 129 |
| Save to folder | logo | 101.50 | 19.70 | 2,928 | 1,657 | 2,504 | 57 / 115 |
| Individual downloads | text | 764.56 | 2.62 | 1,671 | 1,184 | 881 | 90 / 210 |
| Individual downloads | logo | 812.24 | 2.46 | 1,648 | 1,164 | 888 | 100 / 253 |

#### Choosing a method

- **Save ZIP to disk** is a good choice for a single archive. Peak summed Chrome working sets were 24–28% lower than Download ZIP for the matching disk-backed controls. ZIP64 added 132,076 bytes of archive overhead in each case.
- **Save to folder** supports recovery. It used similar memory to ZIP64 and verified 2,000 writes per run with checkpointing enabled.
- **Download ZIP** works when direct saving is unavailable. It retained more memory through the end of export. Its longest observed timer gaps were 247–327 ms across both passes, versus 104–158 ms for both direct-save methods combined.
- **Individual downloads** had the smallest sampled peak but took 6.8–7.2 times as long as Download ZIP in the same first pass. The 1,999 intentional 220 ms delays alone account for about 440 seconds per run. The individual path did not use the paired export pool. Browser permissions can also interrupt multiple downloads.

All 28,000 outputs passed verification. Across all seven runs for each watermark, the JPEG manifests matched byte for byte. The text runs produced 880,282,006 bytes of JPEG data each and the logo runs produced 868,749,702 bytes each. All 12 bulk runs returned exactly 2,000 completed worker crops. The page JavaScript heap after garbage collection was 33–34 MB across all runs, which excludes most of the image, browser and archive memory.

## Adaptive exports in the v1.4.0 development build

[Raw results](adaptive-exports.json) and [earlier comparison](export-methods.json)

Build 2e9074f processed the same ordered set of 1,000 unique 12–24 MP JPEGs as 3793c70. Each run exported 2,000 JPEGs at quality 90 with a 32 px border and a bottom-right text or transparent PNG watermark. All 16,000 files matched the earlier SHA-256 manifests byte for byte. Times exclude scanning and verification.

| Destination | Mark | Earlier seconds | New seconds | Earlier peak MB | New peak MB |
| --- | --- | ---: | ---: | ---: | ---: |
| Folder | Text | 111.0 | 142.3 | 2070 | 2180 |
| Folder | Logo | 128.9 | 115.1 | 2099 | 2208 |
| ZIP64 to disk | Text | 119.1 | 245.6 | 2070 | 2151 |
| ZIP64 to disk | Logo | 116.6 | 133.4 | 2137 | 2261 |
| Download ZIP | Text | 127.8 | 117.5 | 2872 | 2246 |
| Download ZIP | Logo | 139.5 | 141.9 | 2816 | 2261 |
| Individual | Text | 764.6 | 262.3 | 1671 | 1972 |
| Individual | Logo | 812.2 | 256.8 | 1648 | 1953 |

We used fresh persistent profiles in offline headless Chrome 159 on Windows with an i5-12600KF and 32 GB RAM. Earlier individual runs used private profiles. Peak memory sums sampled Chrome process working sets and may count shared pages twice.

Individual downloads took 66–68% less time with two workers and overlapping download delays, at a cost of about 300 MB more peak memory. The 95th percentile interval for a 50 ms page timer fell from 90–100 ms to 54–55 ms. Temporary browser storage reduced regular ZIP peak memory by 20–22%.

Direct saves varied with system load. CPU usage reached 100% during the 245.6 s run. In four alternating-order checks on 150 photos (earlier, new, new, earlier), text ZIP64 took 19.5, 15.7, 14.7 and 16.8 seconds. We repeated both text direct saves with all 1,000 photos and verified all 8,000 additional files.

| Full repeat | Earlier seconds | New seconds | Earlier peak MB | New peak MB |
| --- | ---: | ---: | ---: | ---: |
| ZIP64 to disk | 111.0 | 75.4 | 2153 | 2282 |
| Folder | 102.1 | 73.7 | 2052 | 2283 |

The repeat shows a speed benefit at higher memory use on this machine. The spread across runs makes a general speed estimate for direct saves unreliable.
