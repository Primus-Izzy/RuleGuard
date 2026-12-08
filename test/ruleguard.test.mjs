// Unit tests for RuleGuard's server code, run against the in-memory Apps Script mock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function newRuntime(options = {}) {
  const rt = createAddonRuntime(SRC, options);
  assert.equal(rt.loadError, null);
  rt.open('FULL');
  return rt;
}

function setUp(options) {
  const rt = newRuntime(options);
  assert.equal(rt.call('setupTemplates').success, true);
  return rt;
}

/** The validation rule of one cell as plain data (dates as ISO strings, ranges as A1). */
function ruleAt(rt, a1) {
  return JSON.parse(rt.eval(`(() => {
    const rule = SpreadsheetApp.getActiveSpreadsheet().getRange(${JSON.stringify(a1)}).getDataValidation();
    if (!rule) return 'null';
    const plain = v => Object.prototype.toString.call(v) === '[object Date]' ? v.toISOString() : (v && v.getA1Notation ? v.getA1Notation() : v);
    return JSON.stringify({ type: String(rule.getCriteriaType()), values: rule.getCriteriaValues().map(plain), allowInvalid: rule.getAllowInvalid(), helpText: rule.getHelpText() });
  })()`));
}

/** Sets a rule with Apps Script code, e.g. setRule(rt, 'Sheet1!D2:D11', 'requireNumberBetween(0, 1000).setAllowInvalid(true)'). */
function setRule(rt, a1, builderCode) {
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().getRange(${JSON.stringify(a1)})
    .setDataValidation(SpreadsheetApp.newDataValidation().${builderCode}.build());`);
}

test('onOpen builds the add-on menu in AuthMode.NONE and every item has a handler', () => {
  const rt = createAddonRuntime(SRC);
  const items = rt.open('NONE');
  assert.deepEqual(items.map(i => i.caption), ['Open Validation Manager', 'Setup Templates', 'Audit Validation', 'Clear All Rules', 'Help']);
  assert.ok(rt.state.menus.at(-1).isAddon);
  for (const item of items) assert.ok(rt.hasFunction(item.functionName), item.functionName);
});

test('setup creates starter templates and labelled example cascading data, and never overwrites them', () => {
  const rt = newRuntime();
  const result = rt.callFromClient('setupTemplates');
  assert.deepEqual(result.created, ['Validation Templates', 'Cascading Data']);
  assert.equal(rt.spreadsheet.getActiveSheet().getName(), 'Sheet1', 'the user stays on their sheet');

  const templates = rt.values('Validation Templates');
  assert.deepEqual(templates[0], ['Template ID', 'Template Name', 'Validation Type', 'Values', 'Allow Invalid', 'Show Dropdown', 'Help Text', 'Created Date']);
  assert.deepEqual(templates.slice(1).map(r => r[0]), ['TPL001', 'TPL002', 'TPL003', 'TPL004', 'TPL005', 'TPL006']);
  const year = new Date().getFullYear();
  assert.equal(templates[3][3], '0,100', 'ranges are stored as text, not converted to a number');
  assert.equal(templates[4][3], `${year}-01-01,${year}-12-31`, 'the date template uses the current year');

  const data = rt.values('Cascading Data');
  assert.deepEqual(data[0].slice(0, 4), ['Countries', 'Cities', 'Departments', 'Positions']);
  assert.match(data[0][5], /^Example data/);
  assert.match(result.message, /example rows/);

  rt.call('createValidationTemplate', { name: 'Yes or No', validationType: 'LIST_OF_ITEMS', values: 'Yes,No' });
  const again = rt.callFromClient('setupTemplates');
  assert.deepEqual(again.created, []);
  assert.equal(rt.values('Validation Templates').length, 8);
});

test('createSimpleValidation creates list, number, date and email rules with friendly errors for bad input', () => {
  const rt = newRuntime();
  rt.spreadsheet.setSpreadsheetTimeZone('Asia/Tokyo');
  assert.equal(rt.call('createSimpleValidation', 'E2:E11', 'list', { values: ['Active', 'Pending', 'Inactive'], helpText: 'Pick one' }).success, true);
  assert.deepEqual(ruleAt(rt, 'E5'), { type: 'VALUE_IN_LIST', values: [['Active', 'Pending', 'Inactive'], true], allowInvalid: false, helpText: 'Pick one' });

  rt.call('createSimpleValidation', 'D2:D11', 'number', { min: 0, max: 5000, allowInvalid: true });
  assert.deepEqual(ruleAt(rt, 'D3'), { type: 'NUMBER_BETWEEN', values: [0, 5000], allowInvalid: true, helpText: '' });

  rt.call('createSimpleValidation', 'C2:C11', 'date', { startDate: '2024-01-01', endDate: '2024-12-31' });
  assert.deepEqual(ruleAt(rt, 'C2').values, ['2023-12-31T15:00:00.000Z', '2024-12-30T15:00:00.000Z'], 'midnight in the spreadsheet time zone');

  const email = rt.callFromClient('createSimpleValidation', 'Sheet1!B2:B11', 'email', { errorText: 'ignored' });
  assert.deepEqual(email, { success: true, message: 'Email rule applied to B2:B11.' });
  assert.equal(ruleAt(rt, 'B2').type, 'TEXT_IS_VALID_EMAIL');

  const errors = [
    [['not a range', 'list', { values: ['a'] }], /"not a range" is not a valid range/],
    [['A1:A5', 'list', { values: [' ', ''] }], /at least one list value/],
    [['A1:A5', 'number', { min: 10, max: 1 }], /minimum must not be larger than the maximum/],
    [['A1:A5', 'date', { startDate: '2024-02-30', endDate: '2024-03-01' }], /not a valid date/],
    [['A1:A5', 'phone', {}], /Choose a validation type/],
    [['', 'email', {}], /Range is required/],
  ];
  for (const [args, message] of errors) assert.match(rt.call('createSimpleValidation', ...args).error, message);
  assert.equal(ruleAt(rt, 'A1'), null);
});

test('every starter template applies, including text length and email, which do not exist as builder methods', () => {
  const rt = setUp();
  const { templates } = rt.callFromClient('getValidationTemplates');
  const ranges = { TPL001: 'H2:H5', TPL002: 'B2:B11', TPL003: 'J2:J5', TPL004: 'C2:C11', TPL005: 'E2:E11', TPL006: 'C5:C9' };
  for (const template of templates) {
    const result = rt.call('applyValidationTemplate', template.id, ranges[template.id]);
    assert.equal(result.success, true, `${template.name}: ${result.error}`);
  }
  assert.deepEqual(ruleAt(rt, 'H3'), { type: 'VALUE_IN_LIST', values: [['Low', 'Medium', 'High', 'Critical'], true], allowInvalid: false, helpText: 'Select a priority level' });
  assert.equal(ruleAt(rt, 'B4').type, 'TEXT_IS_VALID_EMAIL');
  assert.deepEqual(ruleAt(rt, 'J2').values, [0, 100]);
  // The LEN formula is anchored on the first cell of the target range.
  assert.deepEqual(ruleAt(rt, 'C6'), { type: 'CUSTOM_FORMULA', values: ['=AND(LEN(C5)>=1,LEN(C5)<=100)'], allowInvalid: false, helpText: 'Enter 1 to 100 characters' });

  assert.match(rt.call('applyValidationTemplate', 'TPL999', 'A1:A3').error, /TPL999 was not found/);
  assert.match(rt.call('applyValidationTemplate', 'TPL001', 'not a range').error, /not a valid range/);
});

test('templates from older sheets still apply: formulas in Values, {cell} placeholders and Error Text', () => {
  const rt = newRuntime({
    spreadsheet: {
      sheets: {
        Data: [['Email'], ['a@b.co']],
        'Validation Templates': [
          ['Template ID', 'Template Name', 'Validation Type', 'Criteria', 'Values', 'Allow Invalid', 'Show Dropdown', 'Help Text', 'Error Text', 'Created Date'],
          ['TPL002', 'Email Format', 'CUSTOM_FORMULA', 'CUSTOM_FORMULA', '=ISEMAIL({cell})', false, false, '', 'Invalid email format', new Date()],
          ['TPL005', 'Status Options', 'LIST_OF_ITEMS', 'VALUE_IN_LIST', 'Active,Inactive', 'FALSE', 'FALSE', 'Select status', 'Please select a valid status', new Date()],
        ],
      },
    },
  });
  assert.equal(rt.call('applyValidationTemplate', 'TPL002', 'Data!A2:A20').success, true);
  assert.deepEqual(ruleAt(rt, 'Data!A2'), { type: 'CUSTOM_FORMULA', values: ['=ISEMAIL(A2)'], allowInvalid: false, helpText: 'Invalid email format' });
  rt.call('applyValidationTemplate', 'TPL005', 'Data!B2:B20');
  assert.deepEqual(ruleAt(rt, 'Data!B2').values, [['Active', 'Inactive'], false], 'Show Dropdown is honoured');

  const listed = rt.callFromClient('getValidationTemplates');
  assert.notEqual(listed, null, 'Created Date is sent as text, not as a Date');
  assert.equal(listed.templates[0].values, '=ISEMAIL({cell})');
});

test('createValidationTemplate validates values, stores them as text and gives unique IDs', () => {
  const rt = setUp();
  const saved = rt.callFromClient('createValidationTemplate', { name: 'Score', validationType: 'NUMBER_BETWEEN', values: ' 1 , 10 ', allowInvalid: true, helpText: '=not a formula' });
  assert.deepEqual(saved, { success: true, templateId: 'TPL007', message: 'Template "Score" saved as TPL007.' });
  const row = rt.values('Validation Templates')[7];
  assert.deepEqual(row.slice(0, 7), ['TPL007', 'Score', 'NUMBER_BETWEEN', '1,10', true, true, '=not a formula']);
  assert.equal(rt.formulas('Validation Templates').length, 0, 'nothing typed by the user became a formula');

  const bad = [
    [{ name: 'Score', validationType: 'NUMBER_BETWEEN', values: '1,2' }, /already exists/],
    [{ name: 'X', validationType: 'NUMBER_BETWEEN', values: 'one,two' }, /needs a minimum and a maximum number/],
    [{ name: 'X', validationType: 'DATE_BETWEEN', values: '2025-12-31,2025-01-01' }, /start date must be on or before the end date/],
    [{ name: 'X', validationType: 'TEXT_LENGTH', values: '1.5,9' }, /two whole numbers/],
    [{ name: 'X', validationType: 'CUSTOM_FORMULA', values: 'ISNUMBER(A1)' }, /must start with =/],
    [{ name: 'X', validationType: 'REGEX', values: 'x' }, /Choose a template type/],
    [{ name: '', validationType: 'EMAIL' }, /Template name is required/],
  ];
  for (const [input, message] of bad) assert.match(rt.call('createValidationTemplate', input).error, message);

  const ids = [];
  for (let i = 0; i < 40; i++) ids.push(rt.call('createValidationTemplate', { name: `List ${i}`, validationType: 'LIST_OF_ITEMS', values: 'a,b' }).templateId);
  assert.equal(new Set(ids).size, 40);
  assert.equal(ids.at(-1), 'TPL047');
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Validation Templates').deleteRow(${rt.values('Validation Templates').length})`);
  assert.equal(rt.call('createValidationTemplate', { name: 'After delete', validationType: 'EMAIL' }).templateId, 'TPL048');
});

test('getValidationRules groups cells into ranges, including rules on empty rows, and is safe for the sidebar', () => {
  const rt = newRuntime();
  setRule(rt, 'Sheet1!E2:E500', "requireValueInList(['Active', 'Pending'], true)");
  setRule(rt, 'Sheet1!G2:H20', 'requireNumberBetween(1, 5).setHelpText("1-5")');
  setRule(rt, 'Sheet1!G21:G30', 'requireNumberBetween(1, 5).setHelpText("1-5")');
  setRule(rt, 'Sheet1!C2', 'requireDateAfter(new Date(Date.UTC(2024, 0, 1, 5)))');

  const result = rt.callFromClient('getValidationRules');
  assert.equal(result.sheetName, 'Sheet1');
  assert.deepEqual(result.rules.map(r => [r.range, r.label, r.cells]), [
    ['C2', 'Date', 1],
    ['E2:E500', 'List', 499],
    ['G2:G30', 'Number', 29],
    ['H2:H20', 'Number', 19],
  ]);
  assert.equal(result.rules[1].description, 'One of: Active, Pending');
  assert.equal(result.rules[2].helpText, '1-5');
  assert.equal(result.rules[0].description, 'A date after 2024-01-01');
  assert.deepEqual(newRuntime().callFromClient('getValidationRules').rules, []);
});

test('the audit checks every rule type it can, including rules that only warn, and reports custom formulas as unchecked', () => {
  const rt = newRuntime({
    spreadsheet: {
      sheets: {
        Sheet1: [
          ['Name', 'Email', 'Score', 'Status', 'Start', 'Done', 'Code', 'Site'],
          ['Ann', 'ann@example.com', 3, 'active', new Date(Date.UTC(2024, 5, 1, 4)), true, 'X-1', 'example.com'],
          ['<b>Bob</b>', 'bob(at)example', 12, 'Lost', new Date(Date.UTC(2023, 5, 1, 4)), 'maybe', 'Y-2', 'not a url'],
          ['Cy', '', 'n/a', 'Pending', 'soon', false, 'X-3', 'https://a.org/x'],
        ],
      },
    },
  });
  setRule(rt, 'Sheet1!B2:B4', 'requireTextIsEmail()');
  setRule(rt, 'Sheet1!C2:C4', 'requireNumberBetween(1, 10).setAllowInvalid(true)');
  setRule(rt, 'Sheet1!D2:D4', "requireValueInList(['Active', 'Pending'], true)");
  setRule(rt, 'Sheet1!E2:E4', 'requireDateOnOrAfter(new Date(Date.UTC(2024, 0, 1, 5)))');
  setRule(rt, 'Sheet1!F2:F4', 'requireCheckbox()');
  setRule(rt, 'Sheet1!G2:G4', 'requireFormulaSatisfied("=LEFT(G2,1)=\\"X\\"")');
  setRule(rt, 'Sheet1!H2:H4', 'requireTextIsUrl()');
  setRule(rt, 'Sheet1!A2:A4', 'requireTextDoesNotContain("<")');

  const audit = rt.callFromClient('auditValidation');
  assert.equal(audit.success, true);
  assert.deepEqual(audit.violations.map(v => v.cell), ['A3', 'B3', 'C3', 'D3', 'E3', 'F3', 'H3', 'C4', 'E4']);
  assert.equal(audit.violationCount, 9);
  assert.equal(audit.uncheckedCells, 3, 'custom formula cells are counted, not guessed');
  assert.equal(audit.checkedCells, 20, 'the blank email cell is skipped');
  const score = audit.violations.find(v => v.cell === 'C3');
  assert.deepEqual(score, { cell: 'C3', value: '12', rule: 'Number', expected: 'A number from 1 to 10' });
  assert.equal(audit.violations[0].value, '<b>Bob</b>');
  assert.equal(audit.violations.find(v => v.cell === 'D3').expected, 'One of: Active, Pending');
});

test('writeAuditReport writes every violation to the Validation Audit sheet; the menu shows a summary', () => {
  const rt = newRuntime();
  setRule(rt, 'Sheet1!D2:D11', 'requireNumberBetween(0, 1000)');
  rt.call('auditValidationMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /^Found 6 violation\(s\) in "Sheet1" \(10 cell\(s\) checked\)\. The details are in the "Validation Audit" sheet\.$/);
  const report = rt.values('Validation Audit');
  assert.deepEqual(report[7], ['Cell', 'Current value', 'Rule', 'Expected']);
  assert.deepEqual(report.slice(8).map(r => r[0]), ['D2', 'D4', 'D6', 'D7', 'D9', 'D11']);
  assert.equal(rt.spreadsheet.getActiveSheet().getName(), 'Validation Audit');

  // Running the audit from the report itself explains what to do.
  assert.match(rt.call('auditValidation').error, /Switch to the sheet you want to audit/);
});

test('Clear All Rules asks first and removes rules from the whole sheet, not only the filled cells', () => {
  const rt = newRuntime();
  setRule(rt, 'Sheet1!E2:E900', "requireValueInList(['Active'], true)");
  setRule(rt, 'Sheet1!Z1000', 'requireCheckbox()');

  rt.env.uiResponses.alert = 'NO';
  rt.call('clearAllRulesMenu');
  assert.equal(ruleAt(rt, 'E2').type, 'VALUE_IN_LIST', 'answering No keeps the rules');

  rt.env.uiResponses.alert = 'YES';
  rt.call('clearAllRulesMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /Removed validation from 900 cell\(s\) in "Sheet1"\./);
  assert.equal(ruleAt(rt, 'E900'), null);
  assert.equal(ruleAt(rt, 'Z1000'), null);

  setRule(rt, 'Sheet1!A2:B5', "requireValueInList(['x'], true)");
  assert.equal(rt.call('removeValidation', 'B2:B5').success, true);
  assert.equal(ruleAt(rt, 'B3'), null);
  assert.equal(ruleAt(rt, 'A3').type, 'VALUE_IN_LIST');
});

test('cascading dropdowns update the child choices when the parent changes, across several levels', () => {
  const rt = setUp();
  const columns = rt.callFromClient('getCascadingColumns').columns;
  assert.deepEqual(columns.map(c => c.name), ['Countries', 'Cities', 'Departments', 'Positions'], 'the example label column is not offered');

  assert.equal(rt.call('createCascadingDropdown', 'H2:H11', 'I2:I11', 1, 2).success, true);
  assert.deepEqual(ruleAt(rt, 'H5').values, [['USA', 'Canada', 'UK'], true]);
  assert.equal(ruleAt(rt, 'I2'), null, 'no child choices until a parent is chosen');
  assert.equal(rt.call('createCascadingDropdown', 'I2:I11', 'J2:J11', 2, 3).success, true);
  assert.equal(ruleAt(rt, 'I2'), null, 'the middle level keeps depending on the first level');

  rt.edit('H2', 'Canada');
  assert.deepEqual(ruleAt(rt, 'I2').values, [['Toronto', 'Vancouver'], true]);
  assert.equal(ruleAt(rt, 'I3'), null, 'only the edited row changes');
  rt.edit('I2', 'Toronto');
  assert.deepEqual(ruleAt(rt, 'J2').values, [['Engineering', 'Sales'], true]);
  rt.edit('J2', 'Sales');

  // A new country clears the city and, one level further, the department.
  rt.edit('H2', 'UK');
  const row = rt.values('Sheet1')[1];
  assert.equal(row[8] ?? '', '');
  assert.equal(row[9] ?? '', '');
  assert.deepEqual(ruleAt(rt, 'I2').values, [['London', 'Manchester'], true]);
  assert.equal(ruleAt(rt, 'J2'), null);

  rt.edit('H2', '');
  assert.equal(ruleAt(rt, 'I2'), null, 'clearing the parent removes the child choices');
  const cascades = rt.callFromClient('getValidationRules').cascades;
  assert.equal(cascades.length, 2);

  // Removing the first level gives the City cells their own full list again.
  rt.call('removeCascade', cascades.find(c => c.parentRange === 'H2:H11').id);
  assert.equal(ruleAt(rt, 'H2'), null);
  assert.deepEqual(ruleAt(rt, 'I3').values[0], ['New York', 'Los Angeles', 'Chicago', 'Toronto', 'Vancouver', 'London', 'Manchester']);
  rt.edit('I3', 'London');
  assert.deepEqual(ruleAt(rt, 'J3').values[0], ['Engineering', 'Finance']);
});

test('cascading setup rejects ranges that cannot work, and removing it stops the updates', () => {
  const rt = setUp();
  const cases = [
    [['H2:I11', 'J2:J11', 1, 2], /must each be a single column/],
    [['H2:H11', 'I3:I12', 1, 2], /cover the same rows/],
    [['H2:H11', 'H2:H11', 1, 2], /different columns/],
    [['H2:H11', 'I2:I11', 1, 9], /Choose columns that exist/],
    [['H2:H11', 'I2:I11', 2, 2], /different data columns/],
  ];
  for (const [args, message] of cases) assert.match(rt.call('createCascadingDropdown', ...args).error, message);

  const noData = newRuntime();
  assert.match(noData.call('createCascadingDropdown', 'H2:H11', 'I2:I11', 1, 2).error, /"Cascading Data" sheet was not found/);

  rt.call('createCascadingDropdown', 'H2:H11', 'I2:I11', 1, 2);
  const [cascade] = rt.callFromClient('getValidationRules').cascades;
  assert.equal(rt.call('removeCascade', cascade.id).success, true);
  assert.equal(ruleAt(rt, 'H2'), null);
  rt.edit('H2', 'Canada');
  assert.equal(ruleAt(rt, 'I2'), null, 'no updates after removal');
  assert.equal(rt.eval('SpreadsheetApp.getActiveSpreadsheet().getNamedRanges().length'), 0);
});

test('getUniqueValues and getSelectedRange fill the sidebar forms', () => {
  const rt = newRuntime();
  assert.deepEqual(rt.callFromClient('getUniqueValues', 'F1:F11'), { success: true, range: 'F1:F11', values: ['Category', 'Sales', 'Marketing', 'Support', 'Engineering'] });
  assert.deepEqual(rt.callFromClient('getUniqueValues', 'Z1:Z3').values, []);
  assert.match(rt.call('getUniqueValues', 'Nope!A1').error, /not a valid range/);

  rt.select('Sheet1!B2:C4');
  assert.deepEqual(rt.callFromClient('getSelectedRange'), { success: true, range: 'B2:C4' });
});

test('the sidebar and the Help dialog render with escaping and the shared styles', () => {
  const rt = newRuntime();
  rt.call('openSidebar');
  assert.equal(rt.lastUi().type, 'sidebar');
  assert.match(rt.lastUi().html, /function escapeHtml/);
  assert.match(rt.lastUi().html, /\.rule-item/);

  rt.call('showHelp');
  assert.equal(rt.lastUi().type, 'modal');
  assert.equal(rt.lastUi().title, 'RuleGuard Help');
  assert.match(rt.lastUi().html, /Dependent \(cascading\) dropdowns/);
});

test('the audit report never clears a "Validation Audit" sheet that RuleGuard did not write', () => {
  const foreign = [['Quarter', 'Revenue'], ['Q1', 100], ['Q2', 120]];
  const rt = newRuntime();
  rt.call('createSimpleValidation', 'Sheet1!D2:D11', 'number', { min: 0, max: 1000 });
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().insertSheet('Validation Audit')`);
  rt.setValues('Validation Audit', foreign);
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sheet1'))`);
  const result = rt.callFromClient('writeAuditReport');
  assert.equal(result.success, false);
  assert.match(result.error, /already exists and was not created by RuleGuard/);
  assert.deepEqual(rt.values('Validation Audit'), foreign, 'the user\'s sheet is untouched');
  rt.call('auditValidationMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /not created by RuleGuard/);
  assert.deepEqual(rt.values('Validation Audit'), foreign);
});

test('the audit report rebuilds its own marked sheet on every run and reuses an empty sheet of that name', () => {
  const rt = newRuntime();
  setRule(rt, 'Sheet1!D2:D11', 'requireNumberBetween(0, 1000)');
  assert.equal(rt.callFromClient('writeAuditReport').success, true);
  assert.equal(rt.values('Validation Audit')[0][0], 'RuleGuard Validation Audit');
  rt.eval(`SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sheet1'))`);
  const length = rt.values('Validation Audit').length;
  assert.equal(rt.callFromClient('writeAuditReport').success, true);
  assert.equal(rt.values('Validation Audit').length, length);
});

test('setup never clears or overwrites a sheet that already has content, whatever its title', () => {
  const own = [['Name', 'Cost'], ['Pump', 1]];
  const rt = newRuntime({ spreadsheet: { name: 'Data', sheets: { 'Validation Templates': own, 'Cascading Data': own } } });
  const result = rt.callFromClient('setupTemplates');
  assert.ok(result.success);
  assert.deepEqual(result.created, []);
  assert.deepEqual(rt.values('Validation Templates'), own);
  assert.deepEqual(rt.values('Cascading Data'), own);
});
