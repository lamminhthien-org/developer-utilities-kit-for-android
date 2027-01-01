import { coreApi } from "./tauri/core";
import { networkDebugApi } from "./tauri/network-debug";
import { toolsApi } from "./tauri/tools";

export const api = {
  ...coreApi,
  ...networkDebugApi,
  ...toolsApi,
};
