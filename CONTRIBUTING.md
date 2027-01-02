# Contributing

Thanks for helping improve Cropperoni. Please open an issue first for larger changes so the intended behavior can be discussed before implementation.

## Local setup

Use Node.js 24 and npm:

```sh
npm ci
npm run dev
```

Before opening a pull request, run:

```sh
npm test
npm run build
```

Changes to image decoding, export, or browser behavior should also be checked with `npm run formats` or `npm run smoke` when practical. The format test may download a checksum-verified HEIC fixture; set `HEIC_FIXTURE` to a local fixture to avoid that download.

## Pull requests

- Keep changes focused and describe the user-visible behavior they affect.
- Include steps to reproduce and screenshots for visual changes where useful.
- Do not add analytics, photo uploads, or other network handling of user images without updating the privacy documentation and discussing the change first.
- Preserve third-party license notices when adding or changing bundled dependencies.
- Make sure generated output, dependencies, and personal photos are not committed unless they are intentional project assets.
