export type DeviceBrand =
  | "Samsung S"
  | "Samsung A"
  | "OPPO"
  | "Vivo"
  | "Other";

export type NotchType =
  | "none"
  | "punch_hole"
  | "punch_hole_left"
  | "waterdrop"
  | "tall_notch"
  | "pill"
  | "double"
  | "waterfall";

export interface DeviceScreenTemplate {
  id: string;
  brand: DeviceBrand;
  series: string;
  name: string;
  year: number;
  width: number;
  height: number;
  density: number; // Logical Android dpi applied via `wm density`
  ppi: number; // Physical panel PPI for reference
  screenInches: number;
  aspectRatio: string;
  refreshRate: number;
  notchType: NotchType;
  notchLabel: string;
  cutoutOverlay: string | null; // Built-in Android RRO package for `cmd overlay`
  cornerRadiusDp: number;
  notes?: string;
  isCustom?: boolean;
}

export const CUTOUT_OVERLAY_OPTIONS: {
  id: string;
  label: string;
  packageName: string | null;
  notchType: NotchType;
  description: string;
}[] = [
  {
    id: "none",
    label: "No Cutout (Reset)",
    packageName: null,
    notchType: "none",
    description: "Disable simulated cutout overlays",
  },
  {
    id: "hole",
    label: "Punch Hole",
    packageName: "com.android.internal.display.cutout.emulation.hole",
    notchType: "punch_hole",
    description: "Single camera hole cutout at top edge",
  },
  {
    id: "tall",
    label: "Tall Notch",
    packageName: "com.android.internal.display.cutout.emulation.tall",
    notchType: "tall_notch",
    description: "Deep center notch (waterdrop / wide notch simulation)",
  },
  {
    id: "corner",
    label: "Corner Cutout",
    packageName: "com.android.internal.display.cutout.emulation.corner",
    notchType: "punch_hole_left",
    description: "Top corner camera cutout (OPPO / older punch-hole left)",
  },
  {
    id: "double",
    label: "Double Cutout",
    packageName: "com.android.internal.display.cutout.emulation.double",
    notchType: "double",
    description: "Dual cutouts on top and bottom edges",
  },
  {
    id: "waterfall",
    label: "Waterfall Edge",
    packageName: "com.android.internal.display.cutout.emulation.waterfall",
    notchType: "waterfall",
    description: "Curved left/right side display insets",
  },
];

export const DEVICE_BRANDS: DeviceBrand[] = [
  "Samsung S",
  "Samsung A",
  "OPPO",
  "Vivo",
  "Other",
];

export const HOLE = "com.android.internal.display.cutout.emulation.hole";
export const TALL = "com.android.internal.display.cutout.emulation.tall";
export const CORNER = "com.android.internal.display.cutout.emulation.corner";
export const WATERFALL = "com.android.internal.display.cutout.emulation.waterfall";

export function computeLogicalViewport(
  width: number,
  height: number,
  density: number,
): { widthDp: number; heightDp: number; smallestWidthDp: number; bucket: string } {
  const scale = density / 160;
  const widthDp = Math.round(width / scale);
  const heightDp = Math.round(height / scale);
  const smallestWidthDp = Math.min(widthDp, heightDp);
  let bucket = "xxxhdpi";
  if (density <= 120) bucket = "ldpi";
  else if (density <= 160) bucket = "mdpi";
  else if (density <= 240) bucket = "hdpi";
  else if (density <= 320) bucket = "xhdpi";
  else if (density <= 480) bucket = "xxhdpi";
  return { widthDp, heightDp, smallestWidthDp, bucket };
}

export function loadCustomTemplates(): DeviceScreenTemplate[] {
  try {
    const raw = localStorage.getItem("duk-custom-screen-templates");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTemplates(templates: DeviceScreenTemplate[]): void {
  try {
    localStorage.setItem(
      "duk-custom-screen-templates",
      JSON.stringify(templates),
    );
  } catch {
    // ignore storage quota errors
  }
}
