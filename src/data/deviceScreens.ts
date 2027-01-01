import type { DeviceScreenTemplate } from "./deviceScreens/types";
import { SAMSUNG_S_TEMPLATES } from "./deviceScreens/samsungS";
import { SAMSUNG_A_TEMPLATES } from "./deviceScreens/samsungA";
import { OPPO_TEMPLATES } from "./deviceScreens/oppo";
import {
  VIVO_TEMPLATES,
  OTHER_TEMPLATES,
} from "./deviceScreens/vivoAndOther";

export type {
  DeviceBrand,
  NotchType,
  DeviceScreenTemplate,
} from "./deviceScreens/types";

export {
  CUTOUT_OVERLAY_OPTIONS,
  DEVICE_BRANDS,
  computeLogicalViewport,
  loadCustomTemplates,
  saveCustomTemplates,
} from "./deviceScreens/types";

export const DEVICE_SCREEN_TEMPLATES: DeviceScreenTemplate[] = [
  ...SAMSUNG_S_TEMPLATES,
  ...SAMSUNG_A_TEMPLATES,
  ...OPPO_TEMPLATES,
  ...VIVO_TEMPLATES,
  ...OTHER_TEMPLATES,
];
