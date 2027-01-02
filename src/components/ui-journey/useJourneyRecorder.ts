import { useCallback, useState } from "react";
import { api } from "../../lib/tauri";
import type { TopActivityInfo, UiSnapshot } from "../../lib/types";
import { formatError, useUiStore } from "../../store/ui";
import { useUiJourneyStore } from "../../store/uiJourney";
import { deriveTapLabel } from "./journeyUtils";
import type {
  JourneyElementMeta,
  JourneyScrollData,
  ScrollDirection,
} from "./types";

const SCROLL_LABELS: Record<ScrollDirection, string> = {
  down: "Scroll Down",
  up: "Scroll Up",
  left: "Swipe Left",
  right: "Swipe Right",
  custom: "Scroll / Swipe",
};

const KEYCODE_HOME = 3;
const KEYCODE_BACK = 4;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function captureWithActivity(
  serial: string,
): Promise<{ snapshot: UiSnapshot; topActivity: TopActivityInfo | null }> {
  const [snapshot, topActivity] = await Promise.all([
    api.captureUiSnapshot(serial),
    api.getTopActivity(serial).catch(() => null),
  ]);
  return { snapshot, topActivity };
}

export function useJourneyRecorder(activeSerial: string | null) {
  const addToast = useUiStore((s) => s.addToast);
  const settleDelayMs = useUiJourneyStore((s) => s.settleDelayMs);
  const currentScreenId = useUiJourneyStore((s) => s.currentScreenId);
  const startJourney = useUiJourneyStore((s) => s.startJourney);
  const recordTransition = useUiJourneyStore((s) => s.recordTransition);
  const recaptureNodeSnapshot = useUiJourneyStore(
    (s) => s.recaptureNodeSnapshot,
  );

  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const handleStartFresh = useCallback(async () => {
    if (!activeSerial) {
      addToast({
        kind: "error",
        title: "No device selected",
        message: "Select an online Android device to start recording a journey.",
      });
      return;
    }
    setBusyLabel("Capturing start screen…");
    try {
      const { snapshot, topActivity } = await captureWithActivity(activeSerial);
      startJourney(snapshot, topActivity);
      addToast({
        kind: "success",
        title: "Journey started",
        message: "Click any button on the live screen to record the next step.",
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to capture start screen",
        message: formatError(err),
      });
    } finally {
      setBusyLabel(null);
    }
  }, [activeSerial, addToast, startJourney]);

  const handleSeedFromInspector = useCallback(
    async (snapshot: UiSnapshot) => {
      let topActivity: TopActivityInfo | null = null;
      if (activeSerial) {
        topActivity = await api.getTopActivity(activeSerial).catch(() => null);
      }
      startJourney(snapshot, topActivity);
      addToast({
        kind: "success",
        title: "Journey initialized from Inspector",
        message: "Click any button on the screen to tap & record the flow.",
      });
    },
    [activeSerial, addToast, startJourney],
  );

  const handleTapOnScreen = useCallback(
    async (
      x: number,
      y: number,
      normX: number,
      normY: number,
      meta: JourneyElementMeta | null,
      note?: string,
    ) => {
      if (!activeSerial) {
        addToast({
          kind: "error",
          title: "No device selected",
          message: "Connect an Android device before tapping.",
        });
        return false;
      }

      const sourceScreenId = useUiJourneyStore.getState().currentScreenId;
      const label = deriveTapLabel(meta, x, y);

      setBusyLabel(`Tapping "${label}"…`);
      try {
        const res = await api.tapPoint(activeSerial, x, y);
        if (!res.success) {
          addToast({
            kind: "error",
            title: "Tap failed",
            message: res.message,
          });
          return false;
        }

        setBusyLabel("Waiting for transition…");
        await sleep(settleDelayMs);

        setBusyLabel("Capturing next screen…");
        const { snapshot, topActivity } =
          await captureWithActivity(activeSerial);

        const result = recordTransition({
          sourceScreenId,
          actionType: "tap",
          label,
          note,
          x,
          y,
          normX,
          normY,
          elementMeta: meta,
          nextSnapshot: snapshot,
          nextTopActivity: topActivity,
        });

        addToast({
          kind: "success",
          title: result.reusedExisting
            ? `Linked "${label}" → existing screen`
            : `Recorded "${label}"`,
          message: `Tap (${x}, ${y})`,
        });
        return true;
      } catch (err) {
        addToast({
          kind: "error",
          title: "Failed to record tap",
          message: formatError(err),
        });
        return false;
      } finally {
        setBusyLabel(null);
      }
    },
    [activeSerial, addToast, recordTransition, settleDelayMs],
  );

  const handleScrollOnScreen = useCallback(
    async (scroll: JourneyScrollData, note?: string) => {
      if (!activeSerial) {
        addToast({
          kind: "error",
          title: "No device selected",
          message: "Connect an Android device before scrolling.",
        });
        return false;
      }

      const sourceScreenId = useUiJourneyStore.getState().currentScreenId;
      const label = SCROLL_LABELS[scroll.direction];
      const cmd = `input swipe ${scroll.x1} ${scroll.y1} ${scroll.x2} ${scroll.y2} ${scroll.durationMs}`;

      setBusyLabel(`${label}…`);
      try {
        const res = await api.runShellCommand(activeSerial, cmd);
        if (!res.success) {
          addToast({
            kind: "error",
            title: "Scroll failed",
            message: res.message || res.stderr,
          });
          return false;
        }

        setBusyLabel("Waiting for transition…");
        await sleep(settleDelayMs);

        setBusyLabel("Capturing scrolled screen…");
        const { snapshot, topActivity } =
          await captureWithActivity(activeSerial);

        const result = recordTransition({
          sourceScreenId,
          actionType: "scroll",
          label,
          note,
          x: scroll.x1,
          y: scroll.y1,
          scroll,
          nextSnapshot: snapshot,
          nextTopActivity: topActivity,
        });

        addToast({
          kind: "success",
          title: result.reusedExisting
            ? `${label} → existing screen`
            : `Recorded "${label}"`,
          message: `(${scroll.x1}, ${scroll.y1}) → (${scroll.x2}, ${scroll.y2})`,
        });
        return true;
      } catch (err) {
        addToast({
          kind: "error",
          title: "Failed to record scroll",
          message: formatError(err),
        });
        return false;
      } finally {
        setBusyLabel(null);
      }
    },
    [activeSerial, addToast, recordTransition, settleDelayMs],
  );

  const handleRerunScroll = useCallback(
    async (scroll: JourneyScrollData, label: string) => {
      if (!activeSerial) return;
      setBusyLabel(`Running ${label}…`);
      try {
        const cmd = `input swipe ${scroll.x1} ${scroll.y1} ${scroll.x2} ${scroll.y2} ${scroll.durationMs}`;
        const res = await api.runShellCommand(activeSerial, cmd);
        if (res.success) {
          addToast({
            kind: "success",
            title: `${label} (${scroll.x1},${scroll.y1} → ${scroll.x2},${scroll.y2})`,
          });
        } else {
          addToast({ kind: "error", title: "Scroll failed", message: res.message });
        }
      } catch (err) {
        addToast({
          kind: "error",
          title: "Scroll failed",
          message: formatError(err),
        });
      } finally {
        setBusyLabel(null);
      }
    },
    [activeSerial, addToast],
  );

  const handleHardwareKey = useCallback(
    async (actionType: "back" | "home", note?: string) => {
      if (!activeSerial) {
        addToast({
          kind: "error",
          title: "No device selected",
        });
        return false;
      }
      const sourceScreenId = useUiJourneyStore.getState().currentScreenId;
      const keycode = actionType === "back" ? KEYCODE_BACK : KEYCODE_HOME;
      const label = actionType === "back" ? "Back" : "Home";

      setBusyLabel(`Pressing ${label}…`);
      try {
        const res = await api.sendKeyevent(activeSerial, keycode);
        if (!res.success) {
          addToast({
            kind: "error",
            title: `${label} key failed`,
            message: res.message,
          });
          return false;
        }

        setBusyLabel("Waiting for transition…");
        await sleep(settleDelayMs);

        setBusyLabel("Capturing screen…");
        const { snapshot, topActivity } =
          await captureWithActivity(activeSerial);

        const result = recordTransition({
          sourceScreenId,
          actionType,
          label,
          note,
          nextSnapshot: snapshot,
          nextTopActivity: topActivity,
        });

        addToast({
          kind: "success",
          title: result.reusedExisting
            ? `${label} → returned to previous screen`
            : `${label} → captured new screen`,
          message: result.reusedExisting
            ? "You can now tap another button to branch a new path."
            : undefined,
        });
        return true;
      } catch (err) {
        addToast({
          kind: "error",
          title: `Failed to send ${label}`,
          message: formatError(err),
        });
        return false;
      } finally {
        setBusyLabel(null);
      }
    },
    [activeSerial, addToast, recordTransition, settleDelayMs],
  );

  const handleRecaptureCurrent = useCallback(
    async (targetNodeId?: string) => {
      const nodeId = targetNodeId ?? currentScreenId;
      if (!activeSerial || !nodeId) return;
      setBusyLabel("Refreshing screen…");
      try {
        const { snapshot, topActivity } =
          await captureWithActivity(activeSerial);
        recaptureNodeSnapshot(nodeId, snapshot, topActivity);
        addToast({ kind: "success", title: "Screen snapshot refreshed" });
      } catch (err) {
        addToast({
          kind: "error",
          title: "Refresh failed",
          message: formatError(err),
        });
      } finally {
        setBusyLabel(null);
      }
    },
    [activeSerial, addToast, currentScreenId, recaptureNodeSnapshot],
  );

  const handleRetapCoords = useCallback(
    async (x: number, y: number, label: string) => {
      if (!activeSerial) return;
      setBusyLabel(`Tapping "${label}"…`);
      try {
        const res = await api.tapPoint(activeSerial, x, y);
        if (res.success) {
          addToast({
            kind: "success",
            title: `Tapped ${label} (${x}, ${y})`,
          });
        } else {
          addToast({ kind: "error", title: "Tap failed", message: res.message });
        }
      } catch (err) {
        addToast({
          kind: "error",
          title: "Tap failed",
          message: formatError(err),
        });
      } finally {
        setBusyLabel(null);
      }
    },
    [activeSerial, addToast],
  );

  return {
    busyLabel,
    isBusy: busyLabel !== null,
    handleStartFresh,
    handleSeedFromInspector,
    handleTapOnScreen,
    handleScrollOnScreen,
    handleHardwareBack: (note?: string) => handleHardwareKey("back", note),
    handleHardwareHome: (note?: string) => handleHardwareKey("home", note),
    handleRecaptureCurrent,
    handleRetapCoords,
    handleRerunScroll,
  };
}
