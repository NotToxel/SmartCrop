import { device } from "./device";
const hints: Record<string, string> = {
  "Preview output":
    "Open a photo to see the actual engine, encoded file size and elapsed render time. This includes queue time and encoding. Unchanged previews reuse the original result.",
  Subject:
    "General isolates a main subject. People uses MediaPipe for portraits.",
  "AI subject framing":
    "Use local foreground detection and scene detail when no face is found.",
  "Custom crop": "Show eight resize handles around the active crop.",
  "Lock ratio": "Preserve the width-to-height ratio as you drag.",
  "Photo resize": "Override the resize engine for these photos only.",
  "Photo background":
    "Keep the original background or remove it with General or People.",
  "Sort by":
    "Order photos and export numbering. Date added follows import order. Resolution compares total pixels.",
  Filter: "Show a subset of photos. Use Export selected to limit the export.",
  Orientation: "Filter by the shape of the original photo.",
  "Preview sizes":
    "Choose which crop panels to display. Change export sizes under Sizes.",
  "Face boxes":
    "Show detected faces in the editor. These outlines stay out of exports.",
  Shade: "Show excluded areas with a solid shade or zebra stripes.",
  Portrait: "Enable the first output size for all photos.",
  Landscape: "Enable the second output size for all photos.",
  "Portrait preset":
    "Choose a portrait layout or set your own pixel dimensions.",
  "Landscape preset":
    "Choose a landscape layout or set your own pixel dimensions.",
  Width: "Output width in pixels. Typing a dimension selects Custom.",
  Height:
    "Output height in pixels. Use the arrows between fields to swap dimensions.",
  "Orientation routing":
    "Crop both applies every enabled size. Matching uses the original photo shape and the slot name.",
  "Portrait minimum fit":
    "Skip a portrait crop if it contains less than this percentage of any detected face.",
  "Landscape minimum fit":
    "Skip a landscape crop if it contains less than this percentage of any detected face.",
  "Detection range":
    "Auto balances speed and detail. Group looks for smaller faces. Close-up scans faster.",
  "Minimum confidence":
    "Lower this to include uncertain faces. Raise it to reject false detections.",
  "Keep everyone in frame":
    "Try to fit all detected faces before favoring larger ones.",
  "Favor closer faces": "Higher values pull the crop toward larger faces.",
  Headroom: "Shift the crop up to leave extra space above faces.",
  "Safety margin":
    "Reserve extra space around each face when fitting everyone.",
  "File format":
    "PNG is lossless. WebP and PNG support transparency. JPEG uses white behind cutouts.",
  Quality:
    "Higher JPEG or WebP quality usually means a larger file. PNG ignores this setting.",
  "Keep photo metadata":
    "Include available EXIF dates, author, copyright, camera and lens names. File creation time is separate.",
  "Upscale to":
    "Use the chosen output dimensions or multiply cropped source pixels.",
  Zoom: "Magnify this crop and drag to reframe it.",
  "Resize engine":
    "Browser is fastest. Pica sharpens edges. AI upscale estimates detail for enlargements.",
  "Remove background":
    "Keep the main subject and remove its surroundings. Check fine edges in Preview output.",
  "Sharpen small inputs":
    "Sharpen the mask input if the crop is under 160 px on its long side. Turn this off if the subject loses detail.",
  Watermark: "Add text, an uploaded logo to each exported crop.",
  "Watermark type": "Choose plain text, a local image.",
  "Watermark image":
    "Use a PNG, JPEG or WebP logo. Reloading clears the uploaded image.",
  "Logo width": "Set the logo width as a percentage of the output width.",
  "Watermark text": "Enter the exact text to place on your photos.",
  "Horizontal position": "Set left to right position within the safe inset.",
  "Vertical position": "Set top to bottom position within the safe inset.",
  Brightness: "Set the color wheel brightness.",
  Font: "Choose a typeface available on this device.",
  "Text color": "Choose a color that contrasts with your photos.",
  "Text size":
    "Text height in pixels at a 1080 px short edge. It scales with the output.",
  "Repeat across image":
    "Tile the mark in staggered rows across the entire crop.",
  Spacing: "Gap between tiles in pixels at a 1080 px short edge.",
  Position: "Anchor the watermark to a corner, edge or center.",
  Inset:
    "Distance from the inside of the border as a percentage of the shorter side.",
  Angle:
    "Rotate clockwise with positive degrees or counterclockwise with negative degrees.",
  Opacity:
    "At 0% the mark is invisible. At 100% it keeps its original opacity.",
  Border: "Draw a border inside the output dimensions.",
  "Border color": "Choose the color of the frame.",
  Thickness: "Border width in output pixels.",
  "Rename files": "Apply a naming pattern to each exported crop.",
  Red: "Red intensity from 0 to 255.",
  Green: "Green intensity from 0 to 255.",
  Blue: "Blue intensity from 0 to 255.",
  Template: "Choose a pattern or edit the text below.",
  "Sequence digits": "Minimum number of digits, padded with zeros.",
  "Letter case": "Change the filename before its extension.",
  "Word separator": "Replace spaces in exported names.",
  Project: "Text inserted at the project token.",
  "Save as": "Store this template in this browser.",
  "Insert field": "Insert a field at the cursor.",
  "Naming pattern":
    "Use ORIGINAL-NAME for the source name and xxx for the sequence number.",
  "Starting number": "The first number used for xxx in this export.",
};
export const hint = (name: string) => ({
  title: hints[name],
  "aria-description": hints[name],
});
const topics = [
  [
    "Choose sizes",
    "Add photos or drop a folder. Start with Custom dimensions or choose a preset in each slot. Disable either slot for a single output. Type values beside sliders and press Enter to apply or Escape to undo.",
  ],
  [
    "Sort photos",
    "Use Sort by under Filters & view to order photos. The arrow reverses the order. Date added follows import order. Resolution compares total pixels. Preview, range selection and export numbering follow this order.",
  ],
  [
    "Review crops",
    "Drag a crop or focus it and use the arrow keys. A manual move keeps the crop even below the minimum fit. Click Kept or Skipped to override. If a size is off, choose Edit sizes and enable it or change orientation routing. No face detected? Try Group or adjust the centered crop yourself.",
  ],
  [
    "Design and name files",
    "In Output, turn on Watermark or Border for a live design preview. Cycle through kept crops with the arrows. Check Preview output for the final resize and background. For custom filenames, turn on Rename files, select text in the pattern, then insert a field. Save a template to reuse it in this browser.",
  ],
  [
    "Quick Edit and previews",
    "Use the expand icon on a photo. Enable Custom crop to drag the eight handles. Turn off Lock ratio for free cropping. Select a size to change its dimensions or zoom. Resize only and Background only isolate a step. Preview output includes all effects. Export → Preview all shows kept crops in pages of 30. Select a thumbnail to edit it. In Framing, AI subject framing looks for foreground subjects and high contrast when no face qualifies.",
  ],
  [
    "Select a range",
    device.touch
      ? "Tap the top-left corner of a photo to select it. Tap more corners to change several photos together. Tap Deselect all to finish."
      : "Hover over the top-left icon and check a photo. " +
        device.modifier +
        "-click toggles individual photos. Check or uncheck a box, then hold Shift and hover to preview a range. Shift-click to apply. " +
        device.modifier +
        "+A selects visible photos. Esc clears selection.",
  ],
  [
    "Apply effects to selected photos",
    "Open a preview to change one photo, or select photos and use the bottom toolbar. On phones, tap Effects. Photo settings override Output for both sizes. Choose “Reset effects” to clear overrides. Use Export selected for just those photos, including any hidden by filters. The main Export button starts with all photos.",
  ],
  [
    "Restore defaults",
    "Use the reset arrow beside a changed value. Reset all restores settings and removes photo effects. Choose “Reset manual crops” separately to undo framing edits.",
  ],
  [
    "Resize and remove backgrounds",
    "Browser uses Canvas. Pica sharpens edges. Find AI upscale in Output or Quick Edit. Choose 2× or 3× the cropped source pixels, or fit the chosen resolution. A 3× model handles enlargements and Browser handles reductions. It can invent texture. For cutouts choose PNG or WebP and check hair, narrow gaps and similar colors in Preview output.",
  ],
  [
    "Export and privacy",
    "Open a photo and choose Preview output to check the encoded result. Export includes every kept crop across filters unless you choose Selected. Photos stay on this device. Keep photo metadata copies supported capture times, camera and author details without GPS. Settings persist after refresh, but photos, edits and logos do not. HEIC and TIFF are converted locally when supported. Animated and multi-page files export as stills.",
  ],
];
export function Guide() {
  return (
    <div className="guide">
      <div className="guideBody">
        <small className="environment">
          SmartCrop v{__VERSION__} · {device.browser} · {device.os}
        </small>
        {topics.map(([title, body]) => (
          <section key={title}>
            <h3>{title}</h3>
            <p>{body}</p>
          </section>
        ))}
        <p>
          {device.folder
            ? "Save to folder and ZIP download are available."
            : "Use Download ZIP to save all photos in this browser."}
        </p>
      </div>
    </div>
  );
}
