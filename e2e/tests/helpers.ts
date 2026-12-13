import { expect, type Page } from "@playwright/test";

const USER_TIMEZONE = "Asia/Kolkata";
const PASSWORD = "RepLog!2345";

export function todayISO(): string {
  return isoDaysAgo(0);
}

/** A YYYY-MM-DD date in Asia/Kolkata, offset from today. */
export function isoDaysAgo(days: number): string {
  const current = new Intl.DateTimeFormat("en-CA", {
    timeZone: USER_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const base = new Date(`${current}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() - days);
  return base.toISOString().slice(0, 10);
}

export function uniqueEmail(label: string): string {
  return `${label}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@gmail.com`;
}

export interface TestUser {
  email: string;
  password: string;
  displayName: string;
}

export async function registerUser(
  page: Page,
  label: string,
): Promise<TestUser> {
  const user: TestUser = {
    email: uniqueEmail(label),
    password: PASSWORD,
    displayName: `E2E ${label}`,
  };

  await page.goto("/register");
  await page.getByLabel("Display name").fill(user.displayName);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByLabel("Confirm password").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(
    page.getByRole("heading", { name: /Welcome back, E2E/ }),
  ).toBeVisible();
  return user;
}

export async function openGroup(
  page: Page,
  slug: string,
  date?: string,
): Promise<void> {
  const query = date ? `?date=${date}` : "";
  await page.goto(`/groups/${slug}${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

export function workoutForm(page: Page) {
  return page.locator('section[aria-labelledby="workout-form-heading"]');
}

export async function fillSet(
  page: Page,
  setNumber: number,
  weightKg: number | string,
  reps: number | string,
): Promise<void> {
  const form = workoutForm(page);
  await form
    .getByLabel(`Set ${setNumber} weight in kilograms`)
    .fill(String(weightKg));
  await form.getByLabel(`Set ${setNumber} repetitions`).fill(String(reps));
}

export async function saveExercise(
  page: Page,
  name: string,
  {
    weightKg = 40,
    reps = 10,
    notes,
  }: { weightKg?: number; reps?: number; notes?: string } = {},
): Promise<void> {
  const form = workoutForm(page);
  await form.getByLabel("Exercise name").fill(name);
  for (const setNumber of [1, 2, 3]) {
    await fillSet(page, setNumber, weightKg, reps);
  }
  if (notes) {
    await form.getByLabel(/Notes/).fill(notes);
  }

  await form.getByRole("button", { name: "Save exercise" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Exercise saved" }).last(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name, exact: true }),
  ).toBeVisible();
}

export async function answerRecovery(
  page: Page,
  label: "Painful" | "Moderate" | "Feels good" | "Doesn't feel anything",
): Promise<void> {
  const section = page.locator('section[aria-labelledby="recovery-heading"]');
  await expect(section).toBeVisible();
  await section.getByRole("button", { name: label }).click();
}
