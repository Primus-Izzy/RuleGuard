# RuleGuard test report

Version 1.1.0, tested 2026-12-08. Built on the owner's latest version (`/home/user/gsheet/RuleGuard`, remediated August 2026) with our January review merged in.

## How it was tested

| Layer | Command | What it covers | Result |
|---|---|---|---|
| Static checks | `npm run check` (also part of `npm test`) | Syntax, sidebar to server wiring, menu handlers, Apps Script API usage typechecked against `@types/google-apps-script`, manifest scopes, inline handlers, unescaped `innerHTML` | 0 errors, 0 warnings |
| Runtime smoke tests | `npm test` | The add-on loads, `onOpen` builds the menu in `AuthMode.NONE` and `FULL` with `createAddonMenu()`, `onInstall` works, every menu item runs on a sample spreadsheet, alone and one after another | pass |
| Unit tests | `npm test` (`test/ruleguard.test.mjs`) | 17 tests, listed below | 17/17 pass |
| Browser test | `npm run test:ui` | Renders the sidebar and the Help dialog in headless Chromium with `google.script.run` wired to the real server code, fills fields and clicks every visible button | pass |

Totals: `npm test` 30 tests, 30 pass, 0 fail; `npm run test:ui` 3 tests, 3 pass, 0 fail.

### Unit tests (`test/ruleguard.test.mjs`)

1. `onOpen` builds the add-on menu in `AuthMode.NONE` and every item points at an existing function.
2. Setup creates the templates sheet (headers, TPL001-TPL006, values stored as text, a date template for the current year) and the *Cascading Data* sheet with labelled example rows, keeps the user on their sheet, and a second run changes nothing.
3. `createSimpleValidation` creates list, number, date (midnight in the spreadsheet's time zone) and email rules, with help text and the allow-invalid option; bad ranges, empty lists, min > max, impossible dates, unknown types and missing ranges get friendly errors and create nothing.
4. Every starter template applies; text length becomes a `LEN` formula anchored on the first cell of the target range; email uses `requireTextIsEmail()`; unknown templates and bad ranges get friendly errors.
5. Templates from the 1.0.0 sheet layout still work: a formula stored in Values is read back as text, `{cell}` is replaced by the first cell, Error Text is used as help text, Show Dropdown is honoured, and the list reaches the sidebar (no `Date` objects).
6. `createValidationTemplate` stores canonical values as text (nothing becomes a formula), rejects duplicates and invalid values with clear messages, and 40 templates get unique sequential IDs; an ID is not reused after its row is deleted.
7. `getValidationRules` groups cells into ranges (vertical runs, merged across columns when identical), finds rules on empty rows far below the data, and describes each rule.
8. The audit checks text, email, number (including a warn-only rule), list (case-insensitive), date, checkbox and URL rules, skips blank cells, counts custom-formula cells as unchecked, and returns display text (markup in a cell stays text).
9. `writeAuditReport` (menu: Audit Validation) writes every violation to the *Validation Audit* sheet, opens it and shows a summary; auditing the report sheet itself explains what to do.
10. **Clear All Rules** asks for confirmation (No keeps the rules) and then removes rules from the whole sheet, including cell Z1000; **Remove** only clears the chosen range.
11. Dependent dropdowns: the parent gets the parent list; picking Canada limits the child on that row to Toronto/Vancouver; a second level (City > Department) works; changing the country clears the city and the department; clearing the parent removes the child list; removing the first level gives the City cells their own list back.
12. Dependent dropdown setup rejects multi-column ranges, mismatched rows, the same column, missing data columns and a missing *Cascading Data* sheet; after removal, edits no longer change anything and the named ranges are deleted.
13. `getUniqueValues` returns distinct display values (and a friendly error for a bad range); `getSelectedRange` returns the selection in A1 notation.
14. The sidebar and the Help dialog render with the escaping helper and the shared styles.
15. The audit report never clears a *Validation Audit* sheet that RuleGuard did not write (A1 must hold its title); the user is told why and their data is unchanged, from the sidebar call and the menu command.
16. The audit report rebuilds its own marked sheet on every run and reuses an empty sheet of that name.
17. Setup never clears or overwrites a sheet that already has content, whatever its title (*Validation Templates* and *Cascading Data* with a user's data are untouched and not listed as created).

### Additional checks done during the review

- **Scripted browser session** (Playwright, same `google.script.run` bridge as the UI harness): on the sample spreadsheet, Setup Templates from the sidebar lists six templates and leaves the active sheet unchanged; three templates and a number rule are applied and the Rules tab shows four grouped ranges; a dependent dropdown is created from the Cascading tab and `onEdit` (simulated with the mock's `rt.edit`) updates and clears the child cell; the unique-values tool fills a new list rule; the audit finds exactly the four violating cells, showing a cell containing `<img src=x onerror=...>` as plain text (nothing injected); the report sheet is written; Remove and Clear All Rules (after the confirm dialog) also remove the dependent dropdown and its named ranges. No page errors or console errors.
- **Mutation check**: each of these original bugs was re-introduced in a scratch copy and made at least one unit test fail: `setErrorText`, `requireTextLengthBetween`, `getErrorText` in the rules scan, the audit skipping warn-only rules, Clear All Rules limited to the data range, random template IDs, the placeholder ("Select parent first") cascade, no `onEdit` trigger, setup clearing existing sheets, UTC date parsing, and a chained dropdown overwriting the middle level.

## What the owner's version had already fixed

The owner's August 2026 version (`/home/user/gsheet/RuleGuard/Code.gs`, `sidebar.html`) differs from the January original in these places. Decision for each:

| Owner's change (their file:line) | Matches our bug | Decision |
|---|---|---|
| `createAddonMenu()` without an argument (`Code.gs:18`) | #19 | Already fixed; kept. |
| Rules scan and audit read `getDataValidations()` / `getValues()` in batch, with `columnToLetter_` / `toA1Notation_` (`Code.gs:185-205, 214-225, 438-456`) | #8 (part) | Already fixed (and the two helpers are equivalent to our `columnLetter_`); kept the batch reads. Still present in their version: both loops call `getErrorText()`, which does not exist (#1), only the data range was scanned, and one entry was listed per cell. |
| `clearAllRulesFromMenu` confirms before clearing (`Code.gs:543-570`) | #12 (part) | Their confirmation is kept (ours is `clearAllRulesMenu`). Theirs still cleared only the data range and returned a result object to nobody; ours clears the whole sheet, also removes dependent dropdowns and reports the outcome. |
| `auditValidationFromMenu` reports the outcome (`Code.gs:763-794`) | #11 (part) | Their intent is kept; ours also writes the *Validation Audit* sheet. |
| `nextRecordId_` sequential IDs with a document-property high-water mark (`Code.gs:665-707`) | #16 | Already fixed; our `nextId_` (same idea) is kept because it also runs under the document lock. |
| `confirmDestructiveSetup_` asks YES/NO and then `sheet.clear()` on *Validation Templates* and *Cascading Data* (`Code.gs:62-68, 709-751`) | #5 (part) | Replaced. On YES it still erases sheets that may not belong to the add-on, and from the sidebar's Setup button it aborts with an error. Setup now never clears anything: it creates missing or empty sheets only and leaves every other sheet unchanged, so no confirmation is needed. |
| `getUiSafe_()` (`Code.gs:709`) | | Not needed: setup shows no dialog from the sidebar. |
| `escapeHtml` and `jsArg` in the sidebar (`sidebar.html:545-549`) | #21 | Ours escapes every inserted value and passes ranges and IDs through `data-` attributes, so `jsArg` is not needed. |
| `for` attributes on labels | accessibility | Kept. |
| Manifest: `Africa/Lagos`, scopes `spreadsheets.currentonly` + `script.container.ui` | | Scopes kept; time zone changed to `Etc/UTC`. |

Of our 26 bugs, the owner's version had fully fixed 2 (#16, #19), partly fixed 5 (#5, #8, #11, #12, #21) and left 19 untouched, including the three non-existent API calls (`getErrorText` at their `Code.gs:229, 458`, `requireTextLengthBetween` at `Code.gs:360`, `setErrorText` at `Code.gs:649`) that their static checker reports.

## Bugs found in the original code

| # | Where (original) | Symptom | Fix |
|---|---|---|---|
| 1 | `src/Code.gs:195, 419` | `DataValidation.getErrorText()` does not exist: the Rules tab failed as soon as the sheet had a rule, and the audit failed at the first violation. | Removed; rules are described from their criteria, type, allow-invalid flag and help text. |
| 2 | `src/Code.gs:326` | `DataValidationBuilder.requireTextLengthBetween()` does not exist: text-length templates always failed. | A `LEN` custom formula anchored on the first cell of the target range. |
| 3 | `src/Code.gs:338, 582` | `DataValidationBuilder.setErrorText()` does not exist: applying any template with Error Text (all five samples) failed, and so did creating a rule with error text. | Removed (Sheets has no separate error message); the help text is shown, and old Error Text is used as help text when there is none. |
| 4 | `src/Code.gs:378-386` | The cascading dropdown was simulated ("in practice, you'd use onEdit triggers"): child cells got a one-item list "Select parent first" that rejected every real value, and nothing ever updated. | Real dependent dropdowns: settings in document properties, named ranges that follow inserted rows, and an `onEdit` trigger that sets each child cell's list from the parent value on its row, clears values that no longer fit and supports chains. |
| 5 | `src/Code.gs:82, 139` | Setup called `sheet.clear()` on existing sheets, so running **Setup Templates** again erased the user's templates and lists. | Setup creates only missing or empty sheets. |
| 6 | `src/Code.gs:105-106` | The "Email Format" sample `=ISEMAIL(A1)` was written as a live formula into the templates sheet (Values read back as `FALSE`), and its fixed `A1` reference checked the wrong cells for any range not starting at A1. | Email templates use `requireTextIsEmail()`; custom formulas can use `{cell}`; values are stored as text. |
| 7 | `src/Code.gs:115-116` | "Date Range Current Year" was hard-coded to 2024. | The starter template uses the current year at setup time. |
| 8 | `src/Code.gs:184-199, 405-424` | Rules and the audit read every cell with its own `getRange(row, col)` call (one service call per cell: very slow, times out on real sheets), scanned only the data range (rules on empty rows were missed) and listed one entry per cell. | Batch `getDataValidations()`/`getValues()`, scan of the whole sheet (capped at 500,000 cells, with a notice), rules grouped into ranges. |
| 9 | `src/Code.gs:412` | The audit treated every cell whose rule allows invalid data as valid, skipping exactly the cells where invalid data can be typed. | All rule cells are checked. |
| 10 | `src/Code.gs:441-459` | List values were compared with `includes` (the number 5 did not match "5"); list-from-range and every number, text, email, URL, checkbox and most date rules were "assumed valid"; custom formulas were counted as valid. | Real checks for every criteria type a script can evaluate; custom formula and relative-date rules are reported as not checked. |
| 11 | `src/Code.gs:22` | The **Audit Validation** menu item ran a function that only returns data: nothing visible happened. | The menu writes the *Validation Audit* sheet and shows a summary. |
| 12 | `src/Code.gs:506-520` | **Clear All Rules** from the menu ran without confirmation and only cleared the data range, so rules on empty rows and columns stayed; from the sidebar it also showed a blocking alert. | Confirmation in the menu, the whole sheet is cleared, the sidebar shows the result inline. |
| 13 | `src/Code.gs:211-241` | Templates were returned with a `Date` (Created Date), so the sidebar received `null` and the Templates tab never worked. | Plain objects with the date as text. |
| 14 | `src/Code.gs:313, 563` | Date ranges were parsed with `new Date('YYYY-MM-DD')` (midnight UTC): one day early west of UTC. | Parsed as midnight in the spreadsheet's time zone, with validation. |
| 15 | `src/Code.gs:299-341` | `template.Values.split()` crashed on numeric cells; Show Dropdown was ignored; `setAllowInvalid` received the raw cell value. | Values read as text (or formula text); Show Dropdown honoured; booleans parsed. |
| 16 | `src/Code.gs:598-600` | Template IDs were `TPL` plus three random digits: duplicates after a few dozen templates. | Sequential IDs from the highest existing number, with a high-water mark in document properties; written under a document lock. |
| 17 | `src/Code.gs:246-277` | Templates were saved without any validation (empty values, impossible ranges, duplicate names), and values were written raw, so `=...` became a formula and `0,100` could become a number. | Validation with clear messages; values stored as text. |
| 18 | `src/Code.gs:525-537` | Unique values could contain `Date` objects (the sidebar received `null`), and bad ranges returned raw exceptions. | Display text, friendly errors. |
| 19 | `src/Code.gs:18` | `createAddonMenu('RuleGuard')`: the real method takes no arguments. | `createAddonMenu()`. |
| 20 | `src/Code.gs:46-51` | Help text used `'\\n'`, so the alert showed literal `\n` characters. | HTML Help dialog with usage instructions. |
| 21 | `src/sidebar.html:594-617, 650-660, 976-989` | Rule help texts, sheet names, template fields and audited cell values were inserted into `innerHTML` unescaped: a cell containing markup was injected into the sidebar. Inline handlers interpolated ranges into JavaScript strings. | `escapeHtml` for every value; ranges and IDs passed through `data-` attributes to top-level handlers. |
| 22 | `src/sidebar.html:478-489` | The cascading data columns were hard-coded (Countries, Cities, Departments, Positions) whatever the *Cascading Data* sheet contained. | Columns are read from the sheet's headers. |
| 23 | `src/sidebar.html:926-930` | Unique values were shown in a message that disappeared after 3 seconds. | Results stay visible, with a button to use them in a list rule. |
| 24 | `src/sidebar.html:1041-1047` | Errors were appended under "Loading..." and removed after 5 seconds, leaving the loading text on screen. | Errors replace the loading text and stay visible. |
| 25 | `src/sidebar.html:1000-1007, 1018-1025` | Errors were shown with `alert()`, and the success message for Remove was wiped by the immediate reload. | Inline messages above the list. |
| 26 | `src/sidebar.html:562` | `showTab` used the implicit global `event`, which does not exist in Firefox. | The button is passed explicitly. |

## New bugs found while merging

| # | Where | Symptom | Fix |
|---|---|---|---|
| 27 | `Code.gs` `writeAuditReport` (our former `src/Code.gs:424`) | The audit report called `sheet.clear()` on any sheet called *Validation Audit*, including a user's own sheet. | The sheet is cleared only if it is empty or A1 holds `RuleGuard Validation Audit`; otherwise a friendly error leaves it unchanged (unit tests 15-17). |

Not a bug, by design: **Clear All Rules** removes validation (never cell values) from the active sheet, which is the command's purpose; it asks for confirmation first in both the menu and the sidebar.

## The owner's checkers

Run on the final `src/` (`tools/` copied to the scratch folder, project placed under `layout/RuleGuard`):

| Checker | Result |
|---|---|
| wiring, apisig, honesty, scopes, addon, tz, stub, dead, silent, run (second setup keeps data), formula, blast, smoke, ux, xss | clean |
| callgraph | reports `RuleGuard_()` as an unresolved call at line ~1177: a false positive, the checker reads the regex `/^RuleGuard_(Parent\|Child)_\d+$/` and the template strings `RuleGuard_Parent_${...}` as a call. No such function is called. |
| crud, injection | nothing to exercise (the checker does not know our add/create function names); formula injection is covered by unit test 6 (template values stored as text) and the audit report writes cell values as text. |
| idtest | skipped: `nextId_` needs arguments the harness cannot supply; unit test 6 proves IDs are unique, also after deletions. |
| finance, logic, locale, undo, preview | not applicable. |

## Known limitations

- The audit cannot evaluate custom formula rules (Apps Script has no formula evaluator); they are counted as "not checked". Relative-date rules (today, past week...) are also not checked.
- Dependent dropdowns are driven by the `onEdit` simple trigger, which runs for edits made in Google Sheets by people. Values written by other scripts, imports or the API do not trigger it; re-select the parent value to refresh the child list. The trigger only runs once the add-on has been used in that spreadsheet.
- Google Sheets limits list dropdowns to a few hundred items; a parent with more child values than that may not show them all.
- Text comparisons in list checks are case-insensitive, to avoid false alarms.
- The Rules tab lists the active sheet only, and scans at most 500,000 cells (a notice is shown for larger sheets).
- If Google Sheets returns a custom-formula rule adjusted per cell, those cells are listed individually instead of as one range.

## Manual checklist (real Google Sheets)

1. Install the test deployment and open a spreadsheet with some data: **Extensions > RuleGuard** shows Open Validation Manager, Setup Templates, Audit Validation, Clear All Rules, Help.
2. **Setup Templates**: the two sheets appear; in *Validation Templates* the Values column shows `0,100` and the date range as text (not numbers).
3. In the sidebar, apply *Priority Levels* to a range with **Use selected cells**: the dropdown appears in Sheets; apply *Short Text* to a range starting below row 1 and check that a 150-character entry is rejected.
4. Create a number rule with *Allow invalid data* ticked, type an out-of-range number (it shows a warning triangle), then **Run Validation Audit**: the cell is listed.
5. **Save Audit Report to a Sheet** and the menu's **Audit Validation**: the *Validation Audit* sheet opens with every violation.
6. On the Cascading tab, link `H2:H20` (Countries) to `I2:I20` (Cities). Pick Canada in H2: I2 offers only Toronto and Vancouver. Pick UK: I2 is cleared and offers London and Manchester. Insert a row above row 2 and check the dropdowns still work on the moved cells.
7. **Get Unique Values** for a column and click **Use these values in a new list rule**: the Create tab is filled in.
8. **Clear All Rules** from the menu: answer No (nothing changes), then Yes (all rules and dependent dropdowns are gone, including rules on empty rows).
9. **Help** opens the dialog; **Close** closes it.
10. (LIVE_TEST_FINDINGS, formula injection) Create a template named `=HYPERLINK("https://example.com","x")` with values `+1,2`: the templates sheet shows the typed text and no formula.
11. Create your own sheet called *Validation Audit* with some data and run **Audit Validation**: you get a message and the sheet is untouched. Run **Setup Templates** twice: the second run says nothing was changed.
12. Open the sidebar with a large sheet (thousands of rows with rules): the Rules tab loads within a few seconds (batch reads).
