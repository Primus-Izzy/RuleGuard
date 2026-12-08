# RuleGuard

Manage Google Sheets data validation in one place: see every rule on a sheet, reuse rules as templates, build dependent (cascading) dropdowns, and audit cells that break their rules.

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy) · **Repository:** https://github.com/Primus-Izzy/RuleGuard · **Website:** https://primus-izzy.github.io/RuleGuard/

## Features

- **Rules overview**: lists every data validation rule on the current sheet, grouped into ranges (for example `E2:E500`), with a plain-language description, the help text, and whether invalid data is rejected or only flagged. Remove a rule, or clear all rules on the sheet (with confirmation). Rules on empty rows are found too.
- **Create rules**: list of items, number range, date range or email address, for any range (`A2:A100`, `Sheet2!B2:B50` or a named range). **Use selected cells** fills a range field from your selection.
- **Templates**: reusable rules stored in a *Validation Templates* sheet. Six starter templates (priority levels, email address, percentage 0-100, dates in the current year, status options, short text) and your own: list of items, number range, date range, text length, email address or custom formula. A custom formula can use `{cell}` for the first cell of the range it is applied to.
- **Dependent (cascading) dropdowns**: pick a value in a parent cell and the child cell on the same row offers only the matching values, from two columns of a *Cascading Data* sheet. Child values that no longer fit are cleared. Chain pairs for three or more levels (Country > City > Department).
- **Unique values**: list the distinct values of a range and turn them into a list rule with one click.
- **Audit**: checks every filled cell of the current sheet against its rule (lists, ranges, numbers, dates, text, email, URL, checkboxes), including rules that only show a warning. Custom formula rules cannot be evaluated by a script and are counted as "not checked". Results appear in the sidebar, and the full report can be written to a *Validation Audit* sheet.
- **Help** dialog with usage instructions.

## Install

**Google Workspace Marketplace:** coming soon.

### Try it from source

**(a) Without any tools**

1. Create a new Google Sheets spreadsheet.
2. Open **Extensions > Apps Script**.
3. For each file in [`src/`](src/), create a file with the same name in the Apps Script editor and paste its contents: `Code.gs` (script file), and `sidebar.html`, `help.html` and `styles.html` (HTML files; enter the name without `.html`).
4. Open **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, then replace the contents of `appsscript.json` with [`src/appsscript.json`](src/appsscript.json).
5. Save, then reload the spreadsheet. The RuleGuard menu appears under **Extensions**.

**(b) With clasp**

```bash
npm install
npm run deploy -- login     # sign in to Google once
npm run deploy -- setup     # creates the Apps Script project and .clasp.json
npm run deploy -- push      # uploads src/
```

Then, in the Apps Script editor (`npm run deploy -- open`), choose **Deploy > Test deployments > Install** and open a spreadsheet to try it.

## Usage

1. **Extensions > RuleGuard > Setup Templates** creates the *Validation Templates* sheet (six starter templates) and the *Cascading Data* sheet (example rows to replace with your own lists). Running it again never overwrites existing sheets.
2. **Extensions > RuleGuard > Open Validation Manager** opens the sidebar on the sheet you are working on.
3. **Rules** tab: review the rules on the current sheet; **Remove** one, or **Clear All Rules**.
4. **Create** tab: enter a range (or click **Use selected cells**), pick a type, fill in its options and help text, then **Create Validation Rule**. Tick *Allow invalid data* to show a warning instead of rejecting input. To reuse a rule, fill in **Save as Template**.
5. **Templates** tab: choose a template and a target range, then **Apply Template**.
6. **Cascading** tab: put your parent/child pairs in the *Cascading Data* sheet (one pair per row, for example a country in column A and a city in column B). Enter the parent range and the child range on the same rows (for example `A2:A100` and `B2:B100`), choose the data columns, then **Create Cascading Dropdown**. Remove it later from the Rules tab.
7. **Audit** tab: **Run Validation Audit** to list the cells that break their rule, or **Save Audit Report to a Sheet** (also **Extensions > RuleGuard > Audit Validation**) to write all of them to the *Validation Audit* sheet (rebuilt on each run; RuleGuard marks it with its title in cell A1 and refuses to overwrite an existing sheet with that name that it did not write).
8. **Extensions > RuleGuard > Help** explains every feature and the templates sheet format.

## Permissions

| Scope | Why |
|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | Read and change data validation rules, create the *Validation Templates*, *Cascading Data* and *Validation Audit* sheets, and read cell values for the audit, in the spreadsheet where you use the add-on only. |
| `https://www.googleapis.com/auth/script.container.ui` | Show the RuleGuard menu, the sidebar, the Help dialog and confirmation messages inside Google Sheets. |

## Privacy

RuleGuard reads and writes only the spreadsheet you use it in, and all data stays there, in your Google account. For dependent dropdowns it stores their settings (which ranges and data columns are linked) in the spreadsheet's document properties and adds named ranges called `RuleGuard_Parent_N` / `RuleGuard_Child_N`, so the dropdowns follow the cells when rows are inserted. It also stores the last template ID number there. RuleGuard does not call any external service and does not collect, send or share any data.

## Development

```bash
npm install
npm test          # static checks, runtime smoke tests and unit tests (node:test)
npm run test:ui   # renders the sidebar and Help dialog in headless Chromium (needs: npx playwright install chromium)
npm run check     # readable static-check report
```

Layout:

- `src/` - the add-on: `Code.gs` (server, including the `onEdit` trigger for dependent dropdowns), `sidebar.html`, `help.html`, `styles.html` (shared CSS), `appsscript.json`
- `test/` - unit tests (`ruleguard.test.mjs`) plus the generic static and smoke tests
- `test-ui/` - browser test for the sidebar and dialog
- `tools/` - static checker, Apps Script mock runtime, UI harness and clasp deploy helper
- `specs/` - original design notes (they describe a larger product than this add-on implements)

See [TESTING.md](TESTING.md) for the test report and [CHANGELOG.md](CHANGELOG.md) for changes.

## Contributing

Issues and pull requests are welcome on GitHub: https://github.com/Primus-Izzy/RuleGuard. Please run `npm test` and `npm run test:ui` before opening a pull request.

## License

MIT. See [LICENSE](LICENSE).
