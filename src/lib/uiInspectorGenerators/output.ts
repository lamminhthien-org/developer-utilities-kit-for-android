import type { UiSnapshot } from "../types";
import { generateAppiumCucumber } from "./cucumber";
import {
  generateAdbCommands,
  generateInstructionJson,
  generateMaestroFlow,
  generateMarkdownDoc,
} from "./formats";
import type {
  ActionableElement,
  GeneratorFormat,
  GeneratorOptions,
} from "./types";
import { toSnakeCase } from "./utils";

export function generateOutput(
  format: GeneratorFormat,
  snapshot: UiSnapshot,
  elements: ActionableElement[],
  options: GeneratorOptions,
): { code: string; filename: string; mime: string } {
  const slug = toSnakeCase(options.screenName, "screen");

  switch (format) {
    case "json":
      return {
        code: generateInstructionJson(snapshot, elements, options),
        filename: `${slug}-instructions.json`,
        mime: "application/json",
      };
    case "adb":
      return {
        code: generateAdbCommands(snapshot, elements, options),
        filename: `${slug}-tap-commands.sh`,
        mime: "text/x-shellscript",
      };
    case "markdown":
      return {
        code: generateMarkdownDoc(snapshot, elements, options),
        filename: `${slug}-ui-guide.md`,
        mime: "text/markdown",
      };
    case "maestro":
      return {
        code: generateMaestroFlow(elements, options),
        filename: `${slug}-flow.yaml`,
        mime: "application/x-yaml",
      };
    case "appium-cucumber": {
      let ext = "js";
      let suffix = "steps";
      if (options.cucumberArtifact === "feature") {
        ext = "feature";
        suffix = "";
      } else if (options.cucumberArtifact === "page-object") {
        suffix = "page";
        ext =
          options.cucumberLanguage === "java"
            ? "java"
            : options.cucumberLanguage === "python-behave"
              ? "py"
              : "js";
      } else {
        ext =
          options.cucumberLanguage === "java"
            ? "java"
            : options.cucumberLanguage === "python-behave"
              ? "py"
              : "js";
      }

      const filename =
        options.cucumberArtifact === "feature"
          ? `${slug}.feature`
          : `${slug}.${suffix}.${ext}`;

      return {
        code: generateAppiumCucumber(elements, options),
        filename,
        mime: "text/plain",
      };
    }
  }
}
