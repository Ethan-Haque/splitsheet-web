import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'

/**
 * Drives a deployed Splitsheet end to end: sign in, build a trip, enter three
 * expenses, and check the balances and settle-up plan the app computes from
 * them. Defaults to production (see `playwright.config.ts`), so a run leaves a
 * real trip behind, printed at the end so it can be opened by hand.
 *
 * Needs E2E_EMAIL/E2E_PASSWORD for an already-confirmed account. A new account
 * can't sign in until its emailed link is followed, and registering a
 * throwaway address would send real mail that bounces.
 */

const stamp = Date.now().toString(36)
const email = process.env.E2E_EMAIL ?? ''
const password = process.env.E2E_PASSWORD ?? ''

// The account's display name: the owner's balance card is found by it.
const OWNER = process.env.E2E_NAME ?? 'Smoke Owner'
const BLAKE = 'Blake'
const CASEY = 'Casey'
const tripName = `Smoke Test ${stamp}`

/**
 * Amounts chosen so every expected figure is exact. The 100.01 taxi split
 * 2:1:1 leaves a single odd cent whose largest remainder is unambiguously the
 * owner's, so the expectation below does not depend on member id ordering.
 */
const EXPENSES = {
  hotel: { description: 'Hotel', amount: '300.00', category: 'Lodging' },
  dinner: { description: 'Dinner', amount: '90.00', category: 'Food' },
  taxi: { description: 'Taxi', amount: '100.01', category: 'Transport' },
}

/** paid - owed, per person, after all three expenses. Sums to zero. */
const EXPECTED_BALANCE = {
  [OWNER]: '+$119.99',
  [BLAKE]: '-$65.00',
  [CASEY]: '-$54.99',
}

/** One creditor: the plan clears both debtors straight into them. */
const EXPECTED_TRANSFERS = [
  { from: BLAKE, to: OWNER, amount: '$65.00' },
  { from: CASEY, to: OWNER, amount: '$54.99' },
]

let context: BrowserContext
let page: Page
let tripUrl = ''
const consoleErrors: string[] = []
const failedResponses: string[] = []

/**
 * The ledger renders every expense twice - a stacked card below sm and a table
 * row above it - so an unfiltered locator resolves two elements, one of them
 * hidden. Everything that reaches into a row goes through this.
 */
function onlyVisible(locator: Locator): Locator {
  return locator.filter({ visible: true })
}

/** The in-ledger add/edit form, which is the one row holding a description box. */
function expenseForm(): Locator {
  return page
    .getByRole('row')
    .filter({ has: page.getByPlaceholder('What was it for?') })
}

/** A person's card under the Balances heading, addressed via the heading itself. */
function balanceCard(person: string): Locator {
  return page
    .locator('xpath=//h2[normalize-space()="Balances"]/../following-sibling::div[1]')
    .locator(':scope > div')
    .filter({ hasText: person })
}

/** The settle-up row for one suggested transfer, via its Mark paid button. */
function transferRow(from: string, to: string): Locator {
  return page
    .locator(`button[title="Record that ${from} paid ${to}"]`)
    .locator('xpath=..')
}

/**
 * Fills the open form row and commits it. `shares` switches the split off
 * equal and weights each person, exercising the cent allocation in the UI.
 */
async function addExpense(
  expense: { description: string; amount: string; category: string },
  paidBy: string,
  shares?: Record<string, string>,
): Promise<void> {
  await page.getByRole('button', { name: 'Add expense' }).click()
  const form = expenseForm()
  await expect(form).toBeVisible()

  // getByLabel('Description') would match the ledger filter bar's search box
  // first and silently filter the ledger instead of typing into the row.
  await onlyVisible(form.getByPlaceholder('What was it for?')).fill(expense.description)
  await onlyVisible(form.getByLabel('Amount')).fill(expense.amount)
  await onlyVisible(form.getByLabel('Paid by')).selectOption({ label: paidBy })
  await onlyVisible(form.getByLabel('Category')).selectOption(expense.category)

  if (shares) {
    await form.getByRole('button', { name: 'Shares', exact: true }).click()
    for (const [person, weight] of Object.entries(shares)) {
      await form.getByLabel(`${person}'s shares`).fill(weight)
    }
  }

  await form.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(form).toBeHidden()
  await expect(onlyVisible(page.getByText(expense.description))).toBeVisible()
}

/** Every balance card, asserted at once. */
async function expectBalances(): Promise<void> {
  for (const [person, amount] of Object.entries(EXPECTED_BALANCE)) {
    await expect(balanceCard(person)).toContainText(amount)
  }
}

test.describe.configure({ mode: 'serial' })

test.describe('live smoke', () => {
  test.skip(
    !email || !password,
    'Set E2E_EMAIL and E2E_PASSWORD to a confirmed account on the target.',
  )

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext()
    page = await context.newPage()

    page.on('console', (msg) => {
      // Chrome logs a bare "Failed to load resource" line for every non-2xx,
      // with no URL to tell the expected ones apart. Responses are checked
      // precisely below; this listener is here for real JS errors.
      if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) {
        consoleErrors.push(msg.text())
      }
    })
    page.on('response', (res) => {
      // The session probe on first paint is a 401 by design, before login.
      const expected401 = res.status() === 401 && res.url().includes('/api/auth/me')
      if (res.status() >= 400 && !expected401) {
        failedResponses.push(`${res.status()} ${res.request().method()} ${res.url()}`)
      }
    })
  })

  test.afterAll(async () => {
    await context?.close()
    console.log(
      [
        '',
        'Left behind on the target:',
        `  trip:     ${tripUrl}`,
        `  account:  ${email}`,
        '',
      ].join('\n'),
    )
  })

  test('serves the auth screen', async () => {
    await page.goto('/')
    await expect(page.getByRole('tab', { name: 'Sign in', selected: true })).toBeVisible()
  })

  test('authenticates', async () => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()

    // The auth screen lives at '/', so a URL check passes while still logged
    // out. The dashboard and the session cookie are the real signals.
    await expect(page.getByRole('button', { name: 'New trip' })).toBeVisible()
    const cookies = await context.cookies()
    expect(cookies.map((c) => c.name)).toContain('session')
  })

  test('creates a trip with three people', async () => {
    await page.getByRole('button', { name: 'New trip' }).click()
    await page.getByLabel('Trip name').fill(tripName)
    // New trip opens as a two-step dialog: details, then people.
    await page.getByRole('dialog').getByRole('button', { name: 'Next', exact: true }).click()

    // Plain names, never emails: an email takes the invite branch and mints an
    // invite for a real address.
    for (const person of [BLAKE, CASEY]) {
      await page.getByLabel('Email or name').fill(person)
      await page.getByLabel('Email or name').press('Enter')
      await expect(page.getByText(person, { exact: true })).toBeVisible()
    }

    await page.getByRole('button', { name: 'Create trip' }).click()

    // The create dialog labels its own "Trip name" box, so a field check passes
    // without having gone anywhere. Wait on the trip screen's own toolbar, then
    // pin the id.
    await expect(page.getByRole('button', { name: 'Add expense' })).toBeVisible()
    await expect(page).toHaveURL(/\/trips\/(?!new(?:$|\?))[^/]+$/)
    await expect(page.getByLabel('Trip name')).toHaveValue(tripName)
    tripUrl = page.url()
  })

  test('records three expenses', async () => {
    await addExpense(EXPENSES.hotel, OWNER)
    await addExpense(EXPENSES.dinner, BLAKE)
    await addExpense(EXPENSES.taxi, CASEY, { [OWNER]: '2', [BLAKE]: '1', [CASEY]: '1' })
  })

  test('computes the balances', async () => {
    await expectBalances()
  })

  test('computes the settle-up plan', async () => {
    await expect(
      page.getByText('Everyone is squared up. Nothing to settle.'),
    ).toBeHidden()

    for (const t of EXPECTED_TRANSFERS) {
      await expect(transferRow(t.from, t.to)).toContainText(t.amount)
    }
    await expect(page.getByRole('button', { name: 'Mark paid' })).toHaveCount(
      EXPECTED_TRANSFERS.length,
    )
  })

  test('persists across a reload', async () => {
    // Never networkidle on an authed page: the /api/events SSE stream stays
    // open forever and the wait never resolves.
    await page.reload()
    await expect(balanceCard(OWNER)).toBeVisible()
    await expectBalances()
  })

  test('logged no console errors or failed requests', () => {
    expect(consoleErrors).toEqual([])
    expect(failedResponses).toEqual([])
  })
})
