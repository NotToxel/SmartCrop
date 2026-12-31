import {
  Layers,
  Zap,
  ScanLine,
  Sparkles,
  Image,
  Scissors,
  Users,
  SlidersHorizontal,
  Images,
  ScanFace,
  UserRoundX,
  CircleSlash,
  TriangleAlert,
  LayoutGrid,
  RectangleVertical,
  RectangleHorizontal,
  Square,
  Columns2,
  Ratio,
  Crop,
  Focus,
  UserRound,
  FileImage,
  Camera,
  Grid2x2,
  Globe,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

export type Choice = {
  icon: ReactNode;
  detail?: string;
  badge?: string;
  title?: string;
};
type Entry = [LucideIcon, string?];
const symbols: Record<string, Entry> = {
  "Output size": [Ratio, "Use the dimensions in Sizes."],
  "Chosen resolution": [Ratio, "Use the dimensions in Sizes."],
  "2× crop": [Ratio],
  "3× crop": [Ratio],
  Balanced: [
    Ratio,
    "Larger faces count more. Small background faces count less.",
  ],
  "Every face": [
    Users,
    "Use the least visible face. Best for group portraits.",
  ],
  Browser: [Zap, "Fast Canvas resizing for everyday use."],
  Pica: [ScanLine, "Sharpens edges and fine detail without AI."],
  "AI upscale": [
    Sparkles,
    "Estimates detail when enlarging. Slower. Uses Browser for reductions.",
  ],
  Keep: [Image, "Leave the original background intact."],
  General: [
    Scissors,
    "Isolate the main subject, including objects and animals.",
  ],
  People: [Users, "Fast portrait cutouts. Keeps people and removes the scene."],
  Mixed: [SlidersHorizontal, "Selected photos have different settings."],
  "All photos": [Images],
  "Faces found": [ScanFace],
  "No face": [UserRoundX],
  Skipped: [CircleSlash],
  Issues: [TriangleAlert],
  "All shapes": [LayoutGrid],
  Portrait: [RectangleVertical],
  Landscape: [RectangleHorizontal],
  Square: [Square],
  "Both sizes": [Columns2],
  "Crop both": [Columns2],
  "Smart match": [Ratio],
  "Match strictly": [Crop],
  Auto: [Focus],
  "Close-up": [UserRound],
  Group: [Users],
  Original: [FileImage, "Keep JPEG, PNG or WebP when possible."],
  JPEG: [Camera, "Compact photos. White behind cutouts."],
  PNG: [Grid2x2, "Lossless with transparency."],
  WebP: [Globe, "Small files with transparency."],
  Text: [Type],

  Image: [Image],
};

export function menuChoice(label: string, value: string): Choice | undefined {
  if (label === "Font")
    return {
      icon: <Type size={17} />,
    };
  if (label === "Position") {
    const x = value.includes("left") ? 4 : value.includes("right") ? 16 : 10;
    const y = value.includes("Top") ? 4 : value.includes("Bottom") ? 16 : 10;
    return {
      icon: (
        <svg width="20" height="20" viewBox="0 0 20 20">
          <rect
            x="1"
            y="1"
            width="18"
            height="18"
            rx="3"
            fill="none"
            stroke="currentColor"
          />
          <circle cx={x} cy={y} r="2.3" fill="currentColor" />
        </svg>
      ),
    };
  }
  const batch = value.startsWith("Default · ");
  const key = value.replace(/^(Default|Remove) · /, "");
  const entry = symbols[key];
  if (!entry) return;
  const [Icon, detail] = batch ? [Layers, "Follow changes in Output."] : entry;
  return { icon: <Icon size={17} strokeWidth={1.8} />, detail };
}
