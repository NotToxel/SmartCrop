import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Crop,
  Download,
  ImagePlus,
  ListChecks,
  PanelsTopLeft,
  WandSparkles,
} from "lucide-react";
import bird from "./samples/Kingfisher.jpg";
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
  "Face priority":
    "Balance faces by area or require every face to meet the minimum fit.",
  "Portrait minimum fit":
    "Skip a portrait crop when its face fit falls below this percentage.",
  "Landscape minimum fit":
    "Skip a landscape crop when its face fit falls below this percentage.",
  "Face scanning":
    "Find faces on this device. Turn off to use just centered crops or AI subject framing.",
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
  Watermark: "Add text or an uploaded logo to each exported crop.",
  "Watermark type": "Choose plain text or a local image.",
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
  {
    name: "Get started",
    jump: "Sizes",
    icon: ImagePlus,
    title: "From photo to finished crop",
    steps: [
      ["Add photos", "Choose files, drop a folder or try the sample library."],
      [
        "Choose sizes",
        "Pick a preset for each shape. Turn off a size to make a single crop.",
      ],
      [
        "Review and export",
        "Drag to adjust the frame. Export all kept crops or use the bottom bar to save only selected photos.",
      ],
    ],
    questions: [
      [
        "Where are the other presets?",
        "Choose More options at the bottom of either preset menu. For exact dimensions, type the width and height in pixels.",
      ],
    ],
  },
  {
    name: "Crop & frame",
    jump: "Framing",
    icon: Crop,
    title: "Keep the right part of a photo",
    steps: [
      [
        "Set the frame",
        "Open a photo with the expand icon. Enable Custom crop and drag a corner or edge. Turn off Lock ratio to change the shape.",
      ],
      [
        "Find a subject",
        "In Framing, turn on AI subject framing. It looks for a foreground subject or strong contrast. Turn Face scanning off to use it on every photo.",
      ],
      [
        "Check the result",
        "The shaded area gets cut away. Drag the frame or focus it and use the arrow keys to move it.",
      ],
    ],
    questions: [
      [
        "Why was a crop skipped?",
        "Open the fit score to see how many faces are inside, cut or outside. Balanced measures visible face area. Every face uses the lowest coverage, so a single missing face gives 0%. Change Face priority in Sizes under Face cut protection. Dragging keeps the crop unless you explicitly skip it.",
      ],
      [
        "Can I ignore someone in the background?",
        "Expand a photo and open Faces to include. Turn off unwanted face thumbnails. Both sizes use your choices. Existing manual crops stay in place. Scanning the photo again resets the face list.",
      ],
      [
        "Why is a size missing?",
        "Check both size switches and Orientation routing in Sizes. Crop both applies every enabled size to each photo.",
      ],
      [
        "What if a face is missing?",
        "Try Group under Detection range for small faces. Lower Minimum confidence to include less certain matches.",
      ],
    ],
  },
  {
    name: "Select & sort",
    jump: "Photos",
    icon: ListChecks,
    title: "Work on several photos at once",
    steps: [
      [
        "Select photos",
        device.touch
          ? "Tap the checkbox in the top-left corner of each photo. Tap again to deselect."
          : "Hover over the top-left icon on a photo and check the box. Hold Shift and hover over another photo to preview the range.",
      ],
      [
        "Change their order",
        "Choose Sort by in the gallery. On a phone, open Filters & view first. The arrow reverses the order, including export numbering.",
      ],
      [
        "Edit together",
        "Use the bottom bar to resize or remove backgrounds. On smaller screens, open Effects. Reset effects restores the Output settings.",
      ],
    ],
    questions: [
      [
        "Do filters change my selection?",
        "Filtering keeps hidden photos selected. The bottom bar counts them. Select visible changes only the current view. The × on the selection bar clears everything.",
      ],
    ],
  },
  {
    name: "Photo effects",
    jump: "Output",
    icon: WandSparkles,
    title: "Resize or remove a background",
    steps: [
      [
        "Browser or Pica",
        "Browser works well for everyday resizing. Try Pica for sharper edges and fine detail.",
      ],
      [
        "AI upscale",
        "Chosen resolution uses the dimensions in Sizes. For a cropped area of 600 × 400 px, 2× produces 1200 × 800 px and 3× produces 1800 × 1200 px.",
      ],
      [
        "Remove background",
        "Try People for portraits or General for objects and animals. Choose PNG or WebP for transparency. JPEG fills cutouts with white.",
      ],
    ],
    questions: [
      [
        "How can I compare the effects?",
        "Expand a photo. Resize only and Background only show one change at a time. Preview output shows the combined result. Check hair, fine edges and any detail AI may have invented.",
      ],
      [
        "Why does AI upscale show Browser?",
        "AI runs only when the crop needs enlarging. Cropperoni uses the browser for reductions.",
      ],
    ],
  },
  {
    name: "Design & names",
    jump: "Output",
    icon: PanelsTopLeft,
    title: "Add a watermark and name your files",
    steps: [
      [
        "Watermark",
        "In Output, switch on Watermark. Enter text or upload a logo. Use the preview to check placement on both shapes.",
      ],
      [
        "Border",
        "Turn on Border, then pick a color and thickness. Cycle through the previews to check light and dark backgrounds.",
      ],
      [
        "Rename files",
        "Highlight part of the pattern and insert a field there. Save the pattern as a template to reuse it.",
      ],
    ],
    questions: [
      [
        "How do I undo changes?",
        "Use the reset arrow next to a setting. Reset all also clears photo effects. Reset manual crops in Framing clears your framing edits separately.",
      ],
    ],
  },
  {
    name: "Export & privacy",
    jump: "Output",
    icon: Download,
    title: "Choose which photos to save",
    steps: [
      [
        "All photos",
        "Preview all shows kept crops in groups of 30. Open a thumbnail to make adjustments. The main Export button includes kept crops across filters.",
      ],
      [
        "Selected photos",
        "Choose Export selected in the bottom bar. Check the number of crops and any hidden selections before saving.",
      ],
      [
        "Save files",
        device.folder
          ? "For large collections, choose Save to folder or Save ZIP to disk where available. Download ZIP can use temporary browser storage for larger archives."
          : "Download ZIP groups files by size. If the archive would exceed 4 GB, export smaller selections.",
      ],
    ],
    questions: [
      [
        "Does Cropperoni upload my photos?",
        "Processing stays on this device. The browser remembers settings after a refresh. Photos, crop edits and uploaded logos disappear when you reload.",
      ],
      [
        "Can I work offline?",
        "The website downloads processing tools and extra samples as needed. Download the standalone HTML file before going offline to keep every feature available.",
      ],
      [
        "How do I resume a folder export?",
        "Use the same browser, photos, order and settings. Reapply any custom edits and logo after a reload. Choose Resume folder export and select the original folder. Cropperoni checks the saved files before continuing. Starting a fresh folder export replaces this progress.",
      ],
      [
        "Can I keep the original capture date?",
        "Enable Keep photo metadata in Output to copy supported capture dates, camera and author details without GPS. The new file creation date can still change.",
      ],
      [
        "Can I export animations?",
        "Animated and multi-page files export as still images. HEIC and TIFF are converted locally when supported.",
      ],
    ],
  },
] as const;
const shapes = [
  ["Portrait", "4:5", 4 / 5],
  ["Square", "1:1", 1],
  ["Landscape", "16:9", 16 / 9],
] as const;
function CropDemo() {
  const [shape, pick] = useState(0);
  const [ratio, measure] = useState(1.5);
  const [label, aspect, r] = shapes[shape];
  const w = Math.min(1, r / ratio),
    h = Math.min(1, ratio / r);
  return (
    <div className="cropDemo">
      <div className="demoPhoto">
        <img
          src={bird}
          alt="Kingfisher perched on a branch"
          onLoad={(e) =>
            measure(
              e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
            )
          }
        />
        <span
          style={{
            width: w * 100 + "%",
            height: h * 100 + "%",
            left: Math.min(1 - w, Math.max(0, 0.69 - w / 2)) * 100 + "%",
            top: (1 - h) * 50 + "%",
          }}
        />
      </div>
      <div className="demoButtons" role="group" aria-label="Try a crop shape">
        {shapes.map(([name, , ratio], i) => (
          <button key={name} aria-pressed={shape === i} onClick={() => pick(i)}>
            <span
              style={{
                width: Math.min(16, 16 * ratio),
                height: Math.min(16, 16 / ratio),
              }}
            />
            {name}
          </button>
        ))}
      </div>
      <small aria-live="polite">
        {label} · {aspect} · Only the bright area is kept.
      </small>
    </div>
  );
}
export function Guide({
  open,
  samples,
}: {
  open: (name: (typeof topics)[number]["jump"] | "samples") => void;
  samples: boolean;
}) {
  const [index, choose] = useState(0);
  const topic = topics[index];
  return (
    <div className="guide">
      <div className="guideNav" role="group" aria-label="Help topics">
        {topics.map(({ name, icon: Icon }, i) => (
          <button
            key={name}
            aria-pressed={index === i}
            onClick={() => choose(i)}
          >
            <Icon size={17} />
            {name}
          </button>
        ))}
      </div>
      <div
        key={index}
        className="guideContent"
        role="region"
        aria-label={topic.name}
        tabIndex={0}
      >
        <h3>{topic.title}</h3>
        <div className="guideLesson">
          <ol>
            {topic.steps.map(([name, detail]) => (
              <li key={name}>
                <strong>{name}</strong>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
          {index < 2 && <CropDemo />}
          {index === 4 && (
            <div className="guideExample">
              <strong>Example filename</strong>
              <small>Original name + sequence</small>
              <code>ORIGINAL-NAME_xxx</code>
              <ChevronDown size={16} />
              <code>Kingfisher_001.jpg</code>
            </div>
          )}
          {index === 2 && !device.touch && (
            <dl className="guideKeys">
              {[
                [device.modifier, "Click", "Toggle one"],
                ["Shift", "Click", "Select a range"],
                [device.modifier, "A", "Select visible"],
                ["Esc", "", "Deselect all"],
              ].map(([key, extra, action]) => (
                <div key={action}>
                  <dt>
                    <kbd>{key}</kbd>
                    {extra && (
                      <>
                        {" "}
                        + <kbd>{extra}</kbd>
                      </>
                    )}
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {topic.questions.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronDown />
            </summary>
            <p>{a}</p>
          </details>
        ))}
        <div className="guideLinks">
          {samples && index === 0 && (
            <button className="primary" onClick={() => open("samples")}>
              Try sample photos
            </button>
          )}
          <button onClick={() => open(topic.jump)}>
            Open {topic.jump}
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
      <small className="environment">
        Cropperoni v{__VERSION__} · {device.browser} · {device.os}
      </small>
    </div>
  );
}
