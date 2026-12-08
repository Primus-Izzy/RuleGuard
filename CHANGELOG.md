# Changelog

## 1.1.0 - 2026-12-08

### Fixed

- The Rules tab and the audit crashed on any sheet with validation rules, because they called `getErrorText()`, which does not exist in Apps Script.
- Applying any template with an error text (all of the samples), creating a rule with an error text, and every text-length template failed, because `setErrorText()` and `requireTextLengthBetween()` do not exist. Text length is now a `LEN` formula on the range's first cell.
- Cascading dropdowns did not work: the child cells got a single "Select parent first" item that rejected every value. Dependent dropdowns are now real: the child list on each row follows the parent value, updates when the parent changes (`onEdit`), clears values that no longer fit and supports several levels.
- **Setup Templates** no longer erases existing *Validation Templates* or *Cascading Data* sheets.
- The audit skipped cells whose rule only shows a warning, treated most rule types (numbers, text, email, URL, checkbox, list from a range) as always valid, and compared list values strictly (5 did not match "5"). It now checks every rule type a script can evaluate and reports custom formula rules as "not checked".
- **Audit Validation** in the menu did nothing visible; it now writes the *Validation Audit* sheet and shows a summary.
- **Clear All Rules** only cleared the filled area of the sheet and ran from the menu without confirmation; it now asks first and clears the whole sheet.
- The Templates tab never loaded because the server sent a `Date` object (which `google.script.run` turns into `null`).
- Rules and the audit read every cell with a separate service call (very slow on real sheets) and missed rules on empty rows; rules are now read in one batch and grouped into ranges.
- The "Email Format" sample became a live formula in the templates sheet and checked the wrong cells; template values are stored as text and custom formulas can use `{cell}` for the first cell of the range.
- Date ranges were saved one day early in time zones west of UTC; dates now use the spreadsheet's time zone.
- Template IDs were random three-digit numbers that collided; they are now sequential and never reused.
- Template values are validated before saving (number and date ranges, text length, formulas, duplicate names).
- Sheet data shown in the sidebar (rule help texts, template fields, audited cell values) is HTML-escaped.
- Errors no longer disappear after a few seconds leaving "Loading..." on screen, and unique values no longer vanish after 3 seconds.
- The Help text showed literal `\n` characters; `createAddonMenu()` is now called without arguments, as the API requires; tab switching no longer relies on the non-standard global `event`.

### Added

- The audit report (*Validation Audit*) is only rebuilt when cell A1 holds RuleGuard's title (or the sheet is empty); a sheet of that name that RuleGuard did not write is left unchanged and the user is told why.
- Help dialog with usage instructions (Extensions > RuleGuard > Help).
- "Use selected cells" buttons for every range field, and named ranges are accepted as ranges.
- Dependent dropdowns listed on the Rules tab, with a Remove button.
- Cascading data columns are read from the *Cascading Data* sheet's headers.
- "Use these values in a new list rule" after Get Unique Values.
- "Save Audit Report to a Sheet" in the sidebar, and audit counts (cells checked, not checked).
- Email Address and Text Length template types; Allow invalid data option for new rules.
- Document lock around template and dropdown changes.
- Unit tests (`test/ruleguard.test.mjs`), README, TESTING.md and marketplace listing data.

### Changed

- New *Validation Templates* sheets have the columns Template ID, Template Name, Validation Type, Values, Allow Invalid, Show Dropdown, Help Text, Created Date (older sheets with Criteria and Error Text columns still work).
- Starter templates: Email Address uses the built-in email rule, the date template uses the current year, and a Short Text (1-100 characters) template was added.
- The *Cascading Data* example rows are labelled as example data.
- Setup leaves you on the sheet you were working on.

### Removed

- The Error Text fields: Google Sheets has no separate error message for data validation (there is no Apps Script API for it). Sheets shows the help text when a cell is selected and when invalid input is rejected; an existing template's Error Text is used as its help text when it has none.
- The unused "Country List" helper column from new *Cascading Data* sheets (the parent list is built from the data column itself).

## 1.0.0

- Original release.
