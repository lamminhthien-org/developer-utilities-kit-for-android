import type { ActionableElement, GeneratorOptions } from "./types";
import {
  escapeDoubleQuote,
  escapeGherkinText,
  toPascalCase,
  toSnakeCase,
} from "./utils";

function javaAppiumBy(el: ActionableElement): string {
  switch (el.preferredLocator.strategy) {
    case "accessibilityId":
      return `AppiumBy.accessibilityId("${escapeDoubleQuote(el.preferredLocator.value)}")`;
    case "id":
      return `AppiumBy.id("${escapeDoubleQuote(el.preferredLocator.value)}")`;
    default:
      return `AppiumBy.xpath("${escapeDoubleQuote(el.preferredLocator.value)}")`;
  }
}

function pythonAppiumBy(el: ActionableElement): string {
  switch (el.preferredLocator.strategy) {
    case "accessibilityId":
      return `(AppiumBy.ACCESSIBILITY_ID, "${escapeDoubleQuote(el.preferredLocator.value)}")`;
    case "id":
      return `(AppiumBy.ID, "${escapeDoubleQuote(el.preferredLocator.value)}")`;
    default:
      return `(AppiumBy.XPATH, "${escapeDoubleQuote(el.preferredLocator.value)}")`;
  }
}

export function generateJavaPageObject(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `// Appium Java Client 9+ Page Object`,
    `// Package: ${options.packageName}`,
    `import io.appium.java_client.AppiumBy;`,
    `import io.appium.java_client.android.AndroidDriver;`,
    `import org.openqa.selenium.By;`,
    `import org.openqa.selenium.WebElement;`,
    ``,
    `public class ${className} {`,
    `    private final AndroidDriver driver;`,
    ``,
    `    public ${className}(AndroidDriver driver) {`,
    `        this.driver = driver;`,
    `    }`,
    ``,
  ];

  for (const el of elements) {
    lines.push(`    // ${el.label} (${el.shortClass})`);
    lines.push(`    public static final By ${el.snakeName.toUpperCase()} = ${javaAppiumBy(el)};`);
  }

  lines.push(``);
  lines.push(`    public WebElement find(By locator) {`);
  lines.push(`        return driver.findElement(locator);`);
  lines.push(`    }`);
  lines.push(``);

  for (const el of elements) {
    const methodSuffix = toPascalCase(el.camelName, "Element");
    if (el.isInput) {
      lines.push(`    public void enter${methodSuffix}(String value) {`);
      lines.push(`        find(${el.snakeName.toUpperCase()}).sendKeys(value);`);
      lines.push(`    }`);
    } else {
      lines.push(`    public void tap${methodSuffix}() {`);
      lines.push(`        find(${el.snakeName.toUpperCase()}).click();`);
      lines.push(`    }`);
    }
    lines.push(``);
  }

  lines.push(`}`);
  return lines.join("\n").trimEnd() + "\n";
}

export function generateJavaSteps(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Steps`;
  const pageClass = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `// Cucumber + Appium Java Step Definitions`,
    `import io.appium.java_client.android.AndroidDriver;`,
    `import io.cucumber.java.en.*;`,
    `import org.openqa.selenium.By;`,
    `import org.openqa.selenium.WebElement;`,
    `import java.util.Map;`,
    `import static org.junit.jupiter.api.Assertions.assertTrue;`,
    ``,
    `public class ${className} {`,
    `    private final AndroidDriver driver;`,
    ``,
    `    private static final Map<String, By> ELEMENTS = Map.ofEntries(`,
  ];

  elements.forEach((el, idx) => {
    const comma = idx === elements.length - 1 ? "" : ",";
    lines.push(
      `        Map.entry("${escapeDoubleQuote(escapeGherkinText(el.label))}", ${pageClass}.${el.snakeName.toUpperCase()})${comma}`,
    );
  });

  lines.push(
    `    );`,
    ``,
    `    public ${className}(AndroidDriver driver) {`,
    `        this.driver = driver;`,
    `    }`,
    ``,
    `    private WebElement resolve(String label) {`,
    `        By locator = ELEMENTS.get(label);`,
    `        if (locator == null) throw new IllegalArgumentException("Unknown element: " + label);`,
    `        return driver.findElement(locator);`,
    `    }`,
    ``,
    `    @Given("the app {string} is launched")`,
    `    public void appIsLaunched(String appPackage) {`,
    `        driver.activateApp(appPackage);`,
    `    }`,
    ``,
    `    @Given("I am on the {string} screen")`,
    `    public void onScreen(String screenName) {`,
    `        // Add screen readiness assertion here if needed`,
    `    }`,
    ``,
    `    @Then("I should see the {string} element")`,
    `    public void shouldSeeElement(String label) {`,
    `        assertTrue(resolve(label).isDisplayed(), label + " should be visible");`,
    `    }`,
    ``,
    `    @When("I tap on the {string} button")`,
    `    public void tapButton(String label) {`,
    `        resolve(label).click();`,
    `    }`,
    ``,
    `    @When("I enter {string} into the {string} field")`,
    `    public void enterIntoField(String text, String label) {`,
    `        resolve(label).sendKeys(text);`,
    `    }`,
    `}`,
  );

  return lines.join("\n").trimEnd() + "\n";
}

export function generatePythonPageObject(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const className = `${toPascalCase(options.screenName, "Screen")}Page`;
  const lines: string[] = [
    `# Appium Python Client Page Object`,
    `# Package: ${options.packageName}`,
    `from appium.webdriver.common.appiumby import AppiumBy`,
    ``,
    ``,
    `class ${className}:`,
  ];

  for (const el of elements) {
    lines.push(`    # ${el.label} (${el.shortClass})`);
    lines.push(`    ${el.snakeName.toUpperCase()} = ${pythonAppiumBy(el)}`);
  }

  lines.push(
    ``,
    `    LOCATORS = {`,
  );

  for (const el of elements) {
    lines.push(
      `        "${escapeDoubleQuote(escapeGherkinText(el.label))}": ${el.snakeName.toUpperCase()},`,
    );
  }

  lines.push(
    `    }`,
    ``,
    `    def __init__(self, driver):`,
    `        self.driver = driver`,
    ``,
    `    def find(self, label: str):`,
    `        locator = self.LOCATORS[label]`,
    `        return self.driver.find_element(*locator)`,
    ``,
    `    def tap(self, label: str):`,
    `        self.find(label).click()`,
    ``,
    `    def enter_text(self, label: str, value: str):`,
    `        self.find(label).send_keys(value)`,
  );

  return lines.join("\n").trimEnd() + "\n";
}

export function generatePythonBehaveSteps(
  elements: ActionableElement[],
  options: GeneratorOptions,
): string {
  const pageClass = `${toPascalCase(options.screenName, "Screen")}Page`;
  const pageModule = `${toSnakeCase(options.screenName, "screen")}_page`;
  const lines: string[] = [
    `# Behave + Appium Python Step Definitions`,
    `# pip install behave Appium-Python-Client`,
    `from behave import given, when, then`,
    `from pages.${pageModule} import ${pageClass}`,
    ``,
    ``,
    `@given('the app "{app_package}" is launched')`,
    `def step_launch_app(context, app_package):`,
    `    context.driver.activate_app(app_package)`,
    `    context.page = ${pageClass}(context.driver)`,
    ``,
    ``,
    `@given('I am on the "{screen_name}" screen')`,
    `def step_on_screen(context, screen_name):`,
    `    # Add screen readiness check here (${elements.length} known elements)`,
    `    pass`,
    ``,
    ``,
    `@then('I should see the "{label}" element')`,
    `def step_should_see(context, label):`,
    `    assert context.page.find(label).is_displayed(), f"{label} is not visible"`,
    ``,
    ``,
    `@when('I tap on the "{label}" button')`,
    `def step_tap_button(context, label):`,
    `    context.page.tap(label)`,
    ``,
    ``,
    `@when('I enter "{text}" into the "{label}" field')`,
    `def step_enter_text(context, text, label):`,
    `    context.page.enter_text(label, text)`,
  ];

  return lines.join("\n").trimEnd() + "\n";
}
