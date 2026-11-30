import { test, expect } from "@playwright/test";

const ADMIN_USER = process.env.EVAL_ADMIN_USERNAME;
const ADMIN_PASS = process.env.EVAL_ADMIN_PASSWORD;
const TECH_USER = process.env.EVAL_TECHNICIAN_USERNAME;
const TECH_PASS = process.env.EVAL_TECHNICIAN_PASSWORD;
const AUDITOR_USER = process.env.EVAL_AUDITOR_USERNAME;
const AUDITOR_PASS = process.env.EVAL_AUDITOR_PASSWORD;

test.beforeAll(() => {
  const required = [
    "EVAL_ADMIN_USERNAME", "EVAL_ADMIN_PASSWORD",
    "EVAL_TECHNICIAN_USERNAME", "EVAL_TECHNICIAN_PASSWORD",
    "EVAL_AUDITOR_USERNAME", "EVAL_AUDITOR_PASSWORD",
  ];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    throw new Error(`Missing required env vars: ${missing.join(", ")}`);
  }
});

async function login(page: any, username: string, password: string) {
  await page.goto("/");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/map/);
}

test("admin can log in and see the 25-cell map", async ({ page }) => {
  await login(page, ADMIN_USER!, ADMIN_PASS!);

  const cells = page.locator(".grid .cell");
  await expect(cells).toHaveCount(25);

  await expect(page.locator(".cell.transfer")).toHaveCount(1);

  await expect(page.getByText("Free storage")).toBeVisible();
  await expect(page.getByText("Occupied storage")).toBeVisible();
  await expect(page.getByText("Transfer point (A1)")).toBeVisible();
});

test("technician can load a pallet into B2 and unload it", async ({ page }) => {
  const palletNumber = `PW-${Date.now()}`;

  await login(page, TECH_USER!, TECH_PASS!);

  // --- PRE-CLEANUP ---
  // If a previous failed test left B2 occupied, unload it first so we start fresh.
  const b2Occupied = page.locator(".cell.occupied").filter({ hasText: "B2" });
  if (await b2Occupied.count() > 0) {
    await b2Occupied.click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Unload" }).click();
    // Wait for the cell to turn green
    await expect(page.locator(".cell.free").filter({ hasText: "B2" })).toBeVisible({ timeout: 5000 });
  }

  // Open the load dialog.
  await page.getByRole("button", { name: "Load pallet" }).click();

  // Fill the five fields from the brief.
  await page.getByLabel("Pallet number").fill(palletNumber);
  await page.getByLabel("Barcode").fill("0123456789");
  await page.getByLabel("Item / product name").fill("Playwright Widget");
  await page.getByLabel("Quantity").fill("5");
  await page.getByLabel("Destination").fill("B2");
  await page.getByRole("button", { name: "Load", exact: true }).click();

  // Wait for the modal to close
  await expect(page.locator(".modal-backdrop")).toHaveCount(0);

  // The destination cell turns red — proves the map refetched after the mutation.
  const b2 = page.locator(".cell.occupied").filter({ hasText: "B2" });
  await expect(b2).toBeVisible({ timeout: 5_000 });

  // Selecting the cell reveals the pallet details.
  await b2.click();
  await expect(page.getByRole("heading", { name: "B2" })).toBeVisible();
  
  // Use exact: true so it ignores the success toast text that might still be on screen
  await expect(page.getByText(palletNumber, { exact: true })).toBeVisible();
  await expect(page.getByText("Playwright Widget", { exact: true })).toBeVisible();

  // Unload it. A confirm dialog appears — accept it.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Unload" }).click();

  // The cell returns to free.
  const b2free = page.locator(".cell.free").filter({ hasText: "B2" });
  await expect(b2free).toBeVisible({ timeout: 5_000 });
});

test("auditor does not see load/unload controls on the map", async ({ page }) => {
  await login(page, AUDITOR_USER!, AUDITOR_PASS!);

  await expect(page.locator(".grid .cell")).toHaveCount(25);
  await expect(page.getByRole("button", { name: "Load pallet" })).toHaveCount(0);
});