/**
 * RuleGuard - Advanced data validation management
 * Author: Isreal Oyarinde
 */

const TEMPLATE_SHEET = 'Validation Templates';
const CASCADE_SHEET = 'Cascading Data';
const AUDIT_SHEET = 'Validation Audit';
const AUDIT_TITLE = 'RuleGuard Validation Audit'; // marker in A1: only a sheet that starts with it is ours to rebuild
const TEMPLATE_HEADERS = ['Template ID', 'Template Name', 'Validation Type', 'Values', 'Allow Invalid', 'Show Dropdown', 'Help Text', 'Created Date'];
const TEMPLATE_TYPES = {
  LIST_OF_ITEMS: 'List of items',
  NUMBER_BETWEEN: 'Number range',
  DATE_BETWEEN: 'Date range',
  TEXT_LENGTH: 'Text length',
  EMAIL: 'Email address',
  CUSTOM_FORMULA: 'Custom formula'
};
const CASCADE_PROPERTY = 'ruleguard.cascades';
const MAX_SCAN_CELLS = 500000;
const MAX_LISTED_VIOLATIONS = 500;
const MAX_REPORTED_VIOLATIONS = 10000;
const USER_ERROR = 'RuleGuardError';

/**
 * Creates menu when add-on is installed
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Creates the add-on menu. Only builds the menu, so it is safe in AuthMode.NONE.
 */
function onOpen(e) {
  SpreadsheetApp.getUi()
    .createAddonMenu()
    .addItem('Open Validation Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Templates', 'setupTemplatesMenu')
    .addItem('Audit Validation', 'auditValidationMenu')
    .addItem('Clear All Rules', 'clearAllRulesMenu')
    .addSeparator()
    .addItem('Help', 'showHelp')
    .addToUi();
}

/**
 * Simple trigger: keeps dependent (cascading) dropdowns in sync when a parent cell changes.
 */
function onEdit(e) {
  if (!e || !e.range || e.authMode === ScriptApp.AuthMode.NONE) return;
  const cascades = readCascades_();
  if (!cascades.length) return;
  refreshDependentDropdowns_(e.source || SpreadsheetApp.getActiveSpreadsheet(), e.range, cascades, true, 0);
}

/**
 * Opens the RuleGuard sidebar
 */
function openSidebar() {
  const html = HtmlService.createTemplateFromFile('sidebar')
    .evaluate()
    .setTitle('RuleGuard');

  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Shows the help dialog
 */
function showHelp() {
  const html = HtmlService.createTemplateFromFile('help')
    .evaluate()
    .setWidth(560)
    .setHeight(620);

  SpreadsheetApp.getUi().showModalDialog(html, 'RuleGuard Help');
}

/**
 * Menu action handlers
 */
function setupTemplatesMenu() {
  const result = setupTemplates();
  const ui = SpreadsheetApp.getUi();
  ui.alert('RuleGuard', result.success ? result.message : result.error, ui.ButtonSet.OK);
}

function auditValidationMenu() {
  const result = writeAuditReport();
  const ui = SpreadsheetApp.getUi();
  ui.alert('RuleGuard', result.success ? result.message : result.error, ui.ButtonSet.OK);
}

function clearAllRulesMenu() {
  const ui = SpreadsheetApp.getUi();
  const sheetName = SpreadsheetApp.getActiveSheet().getName();
  const answer = ui.alert('Clear All Rules',
    `Remove every data validation rule, including dependent dropdowns, from the sheet "${sheetName}"?`,
    ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) return;
  const result = clearAllRules();
  ui.alert('RuleGuard', result.success ? result.message : result.error, ui.ButtonSet.OK);
}

/**
 * Creates the Validation Templates and Cascading Data sheets if they are missing.
 * Never overwrites a sheet that already holds data.
 */
function setupTemplates() {
  return runRuleAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const original = spreadsheet.getActiveSheet();
    const created = [];
    if (ensureSheet_(spreadsheet, TEMPLATE_SHEET, setupValidationTemplatesSheet_)) created.push(TEMPLATE_SHEET);
    if (ensureSheet_(spreadsheet, CASCADE_SHEET, setupCascadingDataSheet_)) created.push(CASCADE_SHEET);
    spreadsheet.setActiveSheet(original);

    let message = created.length
      ? `Created: ${created.join(', ')}. Existing sheets were left unchanged.`
      : 'The Validation Templates and Cascading Data sheets already exist. Nothing was changed.';
    if (created.indexOf(TEMPLATE_SHEET) >= 0) message += ' The templates sheet starts with six ready-to-use templates.';
    if (created.indexOf(CASCADE_SHEET) >= 0) {
      message += ' The Cascading Data sheet starts with example rows (countries and cities, departments and positions); replace them with your own lists.';
    }
    return { success: true, created: created, message: message };
  }, { lock: true });
}

function ensureSheet_(spreadsheet, name, setup) {
  const existing = spreadsheet.getSheetByName(name);
  if (existing && existing.getLastRow() > 0) return false;
  setup(existing || spreadsheet.insertSheet(name));
  return true;
}

/**
 * Sets up validation templates sheet with starter templates
 */
function setupValidationTemplatesSheet_(sheet) {
  writeHeaderRow_(sheet, TEMPLATE_HEADERS, '#673ab7');
  const year = Utilities.formatDate(new Date(), spreadsheetTimeZone_(), 'yyyy');
  const now = new Date();
  const starters = [
    ['Priority Levels', 'LIST_OF_ITEMS', 'Low,Medium,High,Critical', false, true, 'Select a priority level'],
    ['Email Address', 'EMAIL', '', false, false, 'Enter a valid email address'],
    ['Percentage (0-100)', 'NUMBER_BETWEEN', '0,100', false, false, 'Enter a number from 0 to 100'],
    [`Dates in ${year}`, 'DATE_BETWEEN', `${year}-01-01,${year}-12-31`, false, false, `Enter a date in ${year}`],
    ['Status Options', 'LIST_OF_ITEMS', 'Active,Inactive,Pending,Completed', false, true, 'Select a status'],
    ['Short Text (up to 100 characters)', 'TEXT_LENGTH', '1,100', false, false, 'Enter 1 to 100 characters']
  ];
  const rows = starters.map((template, index) => [
    formatId_('TPL', index + 1), template[0], template[1], forceText_(template[2]), template[3], template[4], template[5], now
  ]);
  sheet.getRange(2, 1, rows.length, TEMPLATE_HEADERS.length).setValues(rows);
  sheet.getRange(2, 8, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(1, 4).setNote('List: items separated by commas. Number range and text length: min,max (e.g. 0,100). ' +
    'Date range: YYYY-MM-DD,YYYY-MM-DD. Custom formula: a formula where {cell} stands for the first cell of the range, ' +
    'e.g. =ISNUMBER({cell}). Start a value with an apostrophe if Sheets changes it into a number or date.');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, TEMPLATE_HEADERS.length);
}

/**
 * Sets up cascading data sheet for dependent dropdowns (example rows the user replaces)
 */
function setupCascadingDataSheet_(sheet) {
  writeHeaderRow_(sheet, ['Countries', 'Cities', 'Departments', 'Positions'], '#673ab7');

  const cascadingData = [
    ['USA', 'New York', 'Engineering', 'Software Engineer'],
    ['USA', 'Los Angeles', 'Engineering', 'Senior Engineer'],
    ['USA', 'Chicago', 'Engineering', 'Tech Lead'],
    ['USA', 'New York', 'Marketing', 'Marketing Manager'],
    ['USA', 'Los Angeles', 'Marketing', 'Content Specialist'],
    ['Canada', 'Toronto', 'Engineering', 'Software Engineer'],
    ['Canada', 'Vancouver', 'Engineering', 'DevOps Engineer'],
    ['Canada', 'Toronto', 'Sales', 'Sales Manager'],
    ['UK', 'London', 'Engineering', 'Software Engineer'],
    ['UK', 'Manchester', 'Engineering', 'Frontend Developer'],
    ['UK', 'London', 'Finance', 'Financial Analyst']
  ];
  sheet.getRange(2, 1, cascadingData.length, 4).setValues(cascadingData);

  sheet.getRange(1, 6).setValue('Example data: replace these rows with your own lists.')
    .setFontStyle('italic').setFontColor('#666666');
  sheet.getRange(1, 1).setNote('Each row pairs a parent value with a child value, for example Countries -> Cities ' +
    'and Departments -> Positions. Add your own columns for more lists.');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 4);
}

/**
 * Gets all validation rules on the active sheet, grouped into ranges with the same rule
 */
function getValidationRules() {
  return runRuleAction_(() => {
    const sheet = SpreadsheetApp.getActiveSheet();
    const scan = scanValidations_(sheet);
    return {
      success: true,
      sheetName: sheet.getName(),
      rules: scan.groups,
      truncated: scan.truncated,
      scannedRows: scan.rows,
      cascades: describeCascades_(sheet)
    };
  });
}

/**
 * Gets all validation templates
 */
function getValidationTemplates() {
  return runRuleAction_(() => ({ success: true, templates: loadTemplates_() }));
}

/**
 * Creates a new validation template
 */
function createValidationTemplate(templateData) {
  return runRuleAction_(() => {
    const input = templateData || {};
    const name = requireText_(input.name, 'Template name');
    const type = String(input.validationType || '').trim();
    if (!TEMPLATE_TYPES[type]) {
      throw userError_(`Choose a template type: ${Object.keys(TEMPLATE_TYPES).map(key => TEMPLATE_TYPES[key]).join(', ')}.`);
    }
    const values = normalizeTemplateValues_(type, input.values);

    const sheet = requireSheet_(TEMPLATE_SHEET, 'Run Setup Templates first (Extensions > RuleGuard > Setup Templates).');
    const table = readTable_(sheet, ['Template ID', 'Template Name', 'Validation Type', 'Values']);
    const nameTaken = table.rows.some(row => cellText_(row[table.col['Template Name']]).toLowerCase() === name.toLowerCase());
    if (nameTaken) throw userError_(`A template named "${name}" already exists. Choose another name.`);

    const templateId = nextId_('TPL', table.rows.map(row => row[table.col['Template ID']]));
    sheet.appendRow(rowFromObject_(table.headers, {
      'Template ID': templateId,
      'Template Name': asText_(name),
      'Validation Type': type,
      'Criteria': type,
      'Values': forceText_(values),
      'Allow Invalid': input.allowInvalid === true,
      'Show Dropdown': input.showDropdown !== false,
      'Help Text': asText_(input.helpText),
      'Created Date': new Date()
    }));

    return { success: true, templateId: templateId, message: `Template "${name}" saved as ${templateId}.` };
  }, { lock: true });
}

/**
 * Applies a validation template to a range
 */
function applyValidationTemplate(templateId, range) {
  return runRuleAction_(() => {
    const id = requireText_(templateId, 'Template');
    const target = resolveRange_(range);
    const template = loadTemplates_().find(item => item.id.toUpperCase() === id.toUpperCase());
    if (!template) throw userError_(`Template ${id} was not found in the ${TEMPLATE_SHEET} sheet. Refresh the list.`);

    const builder = buildTemplateRule_(template.type, template.values, target, template.showDropdown);
    builder.setAllowInvalid(template.allowInvalid);
    // Sheets shows the help text when a cell is selected and when invalid input is rejected.
    const helpText = template.helpText || template.errorText;
    if (helpText) builder.setHelpText(helpText);
    target.setDataValidation(builder.build());

    return { success: true, message: `Template "${template.name}" applied to ${rangeLabel_(target)}.` };
  });
}

/**
 * Columns of the Cascading Data sheet that can feed a dependent dropdown
 */
function getCascadingColumns() {
  return runRuleAction_(() => {
    const sheet = requireSheet_(CASCADE_SHEET,
      'Run Setup Templates first, or add a sheet named "Cascading Data" with one column per list.');
    const lastRow = sheet.getLastRow();
    const lastColumn = sheet.getLastColumn();
    if (lastRow < 2 || lastColumn < 1) {
      throw userError_('The Cascading Data sheet is empty. Add a header row and your lists (one column per list).');
    }
    const values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
    const columns = [];
    for (let c = 0; c < lastColumn; c++) {
      const header = cellText_(values[0][c]);
      const hasData = values.slice(1).some(row => cellText_(row[c]) !== '');
      if (header && hasData) columns.push({ index: c + 1, letter: columnLetter_(c + 1), name: header });
    }
    if (columns.length < 2) {
      throw userError_('The Cascading Data sheet needs at least two columns with a header and values (a parent list and a child list).');
    }
    return { success: true, columns: columns };
  });
}

/**
 * Creates a dependent dropdown: the parent range gets a list of parent values, and each child
 * cell offers only the child values that belong to the parent value on the same row. The
 * onEdit trigger updates the child choices whenever a parent cell changes.
 */
function createCascadingDropdown(parentRange, childRange, parentColumn, childColumn) {
  return runRuleAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const parent = resolveRange_(parentRange, 'Parent range');
    const child = resolveRange_(childRange, 'Child range');
    if (parent.getNumColumns() !== 1 || child.getNumColumns() !== 1) {
      throw userError_('Parent and child ranges must each be a single column, for example A2:A100 and B2:B100.');
    }
    if (parent.getSheet().getSheetId() !== child.getSheet().getSheetId() || parent.getRow() !== child.getRow() ||
      parent.getNumRows() !== child.getNumRows()) {
      throw userError_('Parent and child ranges must be on the same sheet and cover the same rows, for example A2:A100 and B2:B100.');
    }
    if (parent.getColumn() === child.getColumn()) {
      throw userError_('Choose different columns for the parent and the child range.');
    }

    const source = requireSheet_(CASCADE_SHEET,
      'Run Setup Templates first, or add a sheet named "Cascading Data" with one column per list.');
    const lastColumn = source.getLastColumn();
    if (source.getLastRow() < 2 || lastColumn < 2) {
      throw userError_('The Cascading Data sheet needs a header row and at least two columns of values.');
    }
    const parentIndex = Number(parentColumn);
    const childIndex = Number(childColumn);
    [parentIndex, childIndex].forEach(index => {
      if (!Number.isInteger(index) || index < 1 || index > lastColumn) {
        throw userError_(`Choose columns that exist in the ${CASCADE_SHEET} sheet (1 to ${lastColumn}).`);
      }
    });
    if (parentIndex === childIndex) throw userError_('Choose different data columns for the parent and the child list.');

    const headers = source.getRange(1, 1, 1, lastColumn).getValues()[0];
    const cascade = {
      sourceSheet: CASCADE_SHEET,
      parentColumn: parentIndex,
      childColumn: childIndex,
      parentHeader: cellText_(headers[parentIndex - 1]) || `Column ${parentIndex}`,
      childHeader: cellText_(headers[childIndex - 1]) || `Column ${childIndex}`
    };
    const parentChoices = Array.from(cascadeOptions_(spreadsheet, cascade).keys());
    if (!parentChoices.length) {
      throw userError_(`The "${cascade.parentHeader}" column of the ${CASCADE_SHEET} sheet has no values.`);
    }

    // A dependent dropdown that already controls these child cells is replaced. Sharing a parent
    // (one parent, several children) and chaining (a child that is also a parent) are allowed.
    removeCascadesWhere_(spreadsheet, existing => {
      const existingChild = spreadsheet.getRangeByName(existing.childName);
      return !existingChild || rangesOverlap_(existingChild, child);
    });
    const properties = PropertiesService.getDocumentProperties();
    cascade.id = (Number(properties.getProperty('ruleguard.lastCascadeId')) || 0) + 1;
    properties.setProperty('ruleguard.lastCascadeId', String(cascade.id));
    cascade.parentName = `RuleGuard_Parent_${cascade.id}`;
    cascade.childName = `RuleGuard_Child_${cascade.id}`;
    // Named ranges move with the cells when rows or columns are inserted above or before them
    spreadsheet.setNamedRange(cascade.parentName, parent);
    spreadsheet.setNamedRange(cascade.childName, child);
    const cascades = readCascades_().concat([cascade]);
    saveCascades_(cascades);

    applyParentDropdown_(spreadsheet, cascade, cascades);
    child.clearDataValidations();
    refreshDependentDropdowns_(spreadsheet, parent, [cascade], false, 0);

    return {
      success: true,
      message: `Dependent dropdown ready: choosing a ${cascade.parentHeader} value in ${rangeLabel_(parent)} limits ` +
        `${rangeLabel_(child)} to the matching ${cascade.childHeader} values.`
    };
  }, { lock: true });
}

/**
 * Removes a dependent dropdown and the validation it created on its parent and child ranges
 */
function removeCascade(cascadeId) {
  return runRuleAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const cascade = readCascades_().find(item => String(item.id) === String(cascadeId));
    if (!cascade) throw userError_('That dependent dropdown no longer exists. Refresh the list.');
    const parent = spreadsheet.getRangeByName(cascade.parentName);
    removeCascadesWhere_(spreadsheet, item => item.id === cascade.id);
    // The parent dropdown was created with this cascade; keep it if another cascade still uses those cells
    const stillUsed = parent && readCascades_().some(item => cascadeTouches_(spreadsheet, item, parent));
    if (parent && !stillUsed) parent.clearDataValidations();
    return { success: true, message: 'Dependent dropdown removed.' };
  }, { lock: true });
}

/**
 * Audits validation rules in the current sheet (returns the violations for the sidebar)
 */
function auditValidation() {
  return runRuleAction_(() => {
    const sheet = SpreadsheetApp.getActiveSheet();
    if (sheet.getName() === AUDIT_SHEET) {
      throw userError_('This is the audit report. Switch to the sheet you want to audit, then run the audit again.');
    }
    const audit = runAudit_(sheet, MAX_LISTED_VIOLATIONS);
    audit.success = true;
    return audit;
  });
}

/**
 * Audits the active sheet and writes every violation to the "Validation Audit" sheet
 */
function writeAuditReport() {
  return runRuleAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getActiveSheet();
    if (sheet.getName() === AUDIT_SHEET) {
      throw userError_('This is the audit report. Switch to the sheet you want to audit, then run the audit again.');
    }
    const audit = runAudit_(sheet, MAX_REPORTED_VIOLATIONS);

    let report = spreadsheet.getSheetByName(AUDIT_SHEET);
    if (report) {
      // Never clear a sheet this add-on did not write: it must carry our title in A1 (or be empty).
      const hasData = report.getLastRow() > 0 || report.getLastColumn() > 0;
      if (hasData && String(report.getRange(1, 1).getValue()) !== AUDIT_TITLE) {
        throw userError_(`The sheet "${AUDIT_SHEET}" already exists and was not created by RuleGuard, so it was left unchanged. ` +
          'Rename or delete it, then run the audit report again.');
      }
      report.clear();
    } else {
      report = spreadsheet.insertSheet(AUDIT_SHEET);
    }
    const rows = [
      [AUDIT_TITLE, '', '', ''],
      ['Sheet audited', asText_(audit.sheetName), '', ''],
      ['Generated', new Date(), '', ''],
      ['Cells checked (cells with a rule and a value)', audit.checkedCells, '', ''],
      ['Violations', audit.violationCount, '', ''],
      ['Not checked (custom formula and relative date rules)', audit.uncheckedCells, '', ''],
      ['', '', '', ''],
      ['Cell', 'Current value', 'Rule', 'Expected']
    ];
    audit.violations.forEach(violation => rows.push([
      violation.cell, forceText_(violation.value), violation.rule, asText_(violation.expected)
    ]));
    if (!audit.violations.length) rows.push(['No violations found.', '', '', '']);
    if (audit.violationCount > audit.violations.length) {
      rows.push([`Only the first ${audit.violations.length} of ${audit.violationCount} violations are listed.`, '', '', '']);
    }

    report.getRange(1, 1, rows.length, 4).setValues(rows);
    report.getRange(1, 1).setFontWeight('bold').setFontSize(14);
    report.getRange(3, 2).setNumberFormat('yyyy-mm-dd hh:mm').setHorizontalAlignment('left');
    report.getRange(8, 1, 1, 4).setFontWeight('bold').setBackground('#ede7f6');
    report.autoResizeColumns(1, 4);
    spreadsheet.setActiveSheet(report);

    return {
      success: true,
      violationCount: audit.violationCount,
      checkedCells: audit.checkedCells,
      uncheckedCells: audit.uncheckedCells,
      message: `Found ${audit.violationCount} violation(s) in "${audit.sheetName}" (${audit.checkedCells} cell(s) checked` +
        `${audit.uncheckedCells ? `, ${audit.uncheckedCells} with custom formula rules not checked` : ''}). ` +
        `The details are in the "${AUDIT_SHEET}" sheet.`
    };
  }, { lock: true });
}

/**
 * Removes validation from a range
 */
function removeValidation(range) {
  return runRuleAction_(() => {
    const target = resolveRange_(range);
    target.clearDataValidations();
    const removed = removeCascadesTouching_(SpreadsheetApp.getActiveSpreadsheet(), target);
    return {
      success: true,
      message: `Validation removed from ${rangeLabel_(target)}.` + (removed ? ` ${removed} dependent dropdown(s) removed.` : '')
    };
  }, { lock: true });
}

/**
 * Clears all validation rules (and dependent dropdowns) from the current sheet
 */
function clearAllRules() {
  return runRuleAction_(() => {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getActiveSheet();
    const maxRows = sheet.getMaxRows();
    const maxColumns = sheet.getMaxColumns();
    const fullSheet = sheet.getRange(1, 1, maxRows, maxColumns);
    // Count first (only when the sheet is small enough to read every rule quickly)
    const countable = maxRows * maxColumns <= MAX_SCAN_CELLS;
    const cells = countable
      ? fullSheet.getDataValidations().reduce((count, row) => count + row.filter(rule => rule).length, 0)
      : null;
    fullSheet.clearDataValidations();
    const removed = removeCascadesTouching_(spreadsheet, fullSheet);

    let message = `Removed every validation rule from "${sheet.getName()}".`;
    if (cells === 0) message = `"${sheet.getName()}" had no validation rules.`;
    if (cells) message = `Removed validation from ${cells} cell(s) in "${sheet.getName()}".`;
    return { success: true, clearedCells: cells, message: message + (removed ? ` ${removed} dependent dropdown(s) removed.` : '') };
  }, { lock: true });
}

/**
 * Gets unique values from a range, e.g. to build a dropdown list
 */
function getUniqueValues(range) {
  return runRuleAction_(() => {
    const target = resolveRange_(range, 'Source range');
    const seen = new Set();
    const values = [];
    target.getDisplayValues().forEach(row => row.forEach(value => {
      const text = String(value).trim();
      if (text && !seen.has(text)) {
        seen.add(text);
        values.push(text);
      }
    }));
    return { success: true, range: rangeLabel_(target), values: values };
  });
}

/**
 * The selected range in A1 notation, so the sidebar can fill a range field
 */
function getSelectedRange() {
  return runRuleAction_(() => {
    const range = SpreadsheetApp.getActiveRange();
    if (!range) throw userError_('Select some cells first.');
    return { success: true, range: rangeLabel_(range) };
  });
}

/**
 * Creates a simple validation rule
 */
function createSimpleValidation(range, type, options) {
  return runRuleAction_(() => {
    const target = resolveRange_(range);
    const settings = options || {};
    let builder;
    let label;

    switch (type) {
      case 'list': {
        const values = parseList_(settings.values);
        if (!values.length) throw userError_('Enter at least one list value.');
        builder = SpreadsheetApp.newDataValidation().requireValueInList(values, true);
        label = 'List';
        break;
      }
      case 'number': {
        const limits = parseNumberPair_([settings.min, settings.max], 'Minimum and maximum');
        builder = SpreadsheetApp.newDataValidation().requireNumberBetween(limits[0], limits[1]);
        label = 'Number range';
        break;
      }
      case 'date': {
        const dates = parseDatePair_([settings.startDate, settings.endDate], 'Start and end date');
        builder = SpreadsheetApp.newDataValidation().requireDateBetween(dates[0], dates[1]);
        label = 'Date range';
        break;
      }
      case 'email':
        builder = SpreadsheetApp.newDataValidation().requireTextIsEmail();
        label = 'Email';
        break;
      default:
        throw userError_('Choose a validation type: list, number range, date range or email.');
    }

    builder.setAllowInvalid(settings.allowInvalid === true);
    const helpText = settings.helpText === null || settings.helpText === undefined ? '' : String(settings.helpText).trim();
    if (helpText) builder.setHelpText(helpText);
    target.setDataValidation(builder.build());

    return { success: true, message: `${label} rule applied to ${rangeLabel_(target)}.` };
  });
}

/**
 * Helper functions
 */
function runRuleAction_(action, options) {
  const lock = options && options.lock ? LockService.getDocumentLock() : null;
  if (lock && !lock.tryLock(20000)) {
    return { success: false, error: 'Another RuleGuard change is in progress. Please try again in a few seconds.' };
  }
  try {
    return action();
  } catch (error) {
    if (error && error.name === USER_ERROR) return { success: false, error: error.message };
    throw error;
  } finally {
    if (lock) lock.releaseLock();
  }
}

function userError_(message) {
  const error = new Error(message);
  error.name = USER_ERROR;
  return error;
}

function requireSheet_(name, hint) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw userError_(`The "${name}" sheet was not found. ${hint}`);
  return sheet;
}

function requireText_(value, label) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) throw userError_(`${label} is required.`);
  return text;
}

/** A range typed by the user ("A2:A100" on the active sheet, or "Sheet2!B2:B50"). */
function resolveRange_(a1, label) {
  const text = requireText_(a1, label || 'Range');
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let range = null;
  try {
    range = spreadsheet.getRange(text);
  } catch (e) {
    range = spreadsheet.getRangeByName(text); // also accept a named range
  }
  if (!range) {
    throw userError_(`"${text}" is not a valid range. Use A1 notation such as A2:A100 or Sheet1!B2:B50, or a named range.`);
  }
  return range;
}

function rangeLabel_(range) {
  const sheetName = range.getSheet().getName();
  const active = SpreadsheetApp.getActiveSheet().getName();
  return sheetName === active ? range.getA1Notation() : `'${sheetName.replace(/'/g, "''")}'!${range.getA1Notation()}`;
}

/** Reads a sheet into { headers, rows, col } where col maps a header to its 0-based index. */
function readTable_(sheet, requiredColumns) {
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(header => String(header).trim());
  const col = {};
  headers.forEach((header, index) => {
    if (header && col[header] === undefined) col[header] = index;
  });
  const missing = requiredColumns.filter(name => col[name] === undefined);
  if (missing.length) {
    throw userError_(`The "${sheet.getName()}" sheet is missing the column(s): ${missing.join(', ')}. ` +
      'Restore the header row (row 1), or delete the sheet and run Setup Templates again.');
  }
  return { headers: headers, rows: values.slice(1), col: col };
}

function rowFromObject_(headers, valuesByHeader) {
  return headers.map(header => (Object.prototype.hasOwnProperty.call(valuesByHeader, header) ? valuesByHeader[header] : ''));
}

function writeHeaderRow_(sheet, headers, color) {
  sheet.getRange(1, 1, 1, headers.length)
    .setValues([headers])
    .setFontWeight('bold')
    .setBackground(color)
    .setFontColor('white');
}

function loadTemplates_() {
  const sheet = requireSheet_(TEMPLATE_SHEET, 'Run Setup Templates first (Extensions > RuleGuard > Setup Templates).');
  const table = readTable_(sheet, ['Template ID', 'Template Name', 'Validation Type', 'Values']);
  const col = table.col;
  const timeZone = spreadsheetTimeZone_();
  // A formula typed into the Values column (older templates) is read back as its formula text
  const formulas = table.rows.length ? sheet.getRange(2, col.Values + 1, table.rows.length, 1).getFormulas() : [];
  const text = (row, header) => (col[header] === undefined ? '' : cellText_(row[col[header]], timeZone));

  return table.rows
    .map((row, index) => {
      const type = text(row, 'Validation Type').toUpperCase();
      return {
        id: text(row, 'Template ID'),
        name: text(row, 'Template Name'),
        type: type,
        typeLabel: TEMPLATE_TYPES[type] || type,
        values: formulas[index][0] || text(row, 'Values'),
        allowInvalid: col['Allow Invalid'] === undefined ? false : toBoolean_(row[col['Allow Invalid']], false),
        showDropdown: col['Show Dropdown'] === undefined ? true : toBoolean_(row[col['Show Dropdown']], true),
        helpText: text(row, 'Help Text'),
        errorText: text(row, 'Error Text'),
        created: col['Created Date'] === undefined ? '' : displayDate_(row[col['Created Date']], timeZone)
      };
    })
    .filter(template => template.id !== '');
}

/** Builds (and validates) the rule a template describes, for a target range. */
function buildTemplateRule_(type, valuesText, target, showDropdown) {
  const builder = SpreadsheetApp.newDataValidation();
  const firstCell = columnLetter_(target.getColumn()) + target.getRow();
  switch (type) {
    case 'LIST_OF_ITEMS': {
      const items = parseList_(valuesText);
      if (!items.length) throw userError_('A list template needs at least one value, separated by commas.');
      return builder.requireValueInList(items, showDropdown !== false);
    }
    case 'NUMBER_BETWEEN': {
      const limits = parseNumberPair_(splitPair_(valuesText), 'A number range');
      return builder.requireNumberBetween(limits[0], limits[1]);
    }
    case 'DATE_BETWEEN': {
      const dates = parseDatePair_(splitPair_(valuesText), 'A date range');
      return builder.requireDateBetween(dates[0], dates[1]);
    }
    case 'TEXT_LENGTH': {
      const limits = parseNumberPair_(splitPair_(valuesText), 'A text length');
      if (!Number.isInteger(limits[0]) || !Number.isInteger(limits[1]) || limits[0] < 0) {
        throw userError_('A text length needs two whole numbers, for example 1,100.');
      }
      // There is no text-length rule in Apps Script; a LEN formula on the range's first cell does the same.
      return builder.requireFormulaSatisfied(`=AND(LEN(${firstCell})>=${limits[0]},LEN(${firstCell})<=${limits[1]})`);
    }
    case 'EMAIL':
      return builder.requireTextIsEmail();
    case 'CUSTOM_FORMULA': {
      const formula = String(valuesText || '').trim();
      if (formula.charAt(0) !== '=') throw userError_('A custom formula must start with =, for example =ISNUMBER({cell}).');
      return builder.requireFormulaSatisfied(formula.replace(/\{cell\}/gi, firstCell));
    }
    default:
      throw userError_(`Unsupported template type "${type}". Use one of: ${Object.keys(TEMPLATE_TYPES).join(', ')}.`);
  }
}

/** Validates template values and returns them in the canonical text form stored in the sheet. */
function normalizeTemplateValues_(type, raw) {
  const text = raw === null || raw === undefined ? '' : String(raw).trim();
  switch (type) {
    case 'LIST_OF_ITEMS': {
      const items = parseList_(text);
      if (!items.length) throw userError_('Enter the list values separated by commas, for example Low,Medium,High.');
      return items.join(',');
    }
    case 'NUMBER_BETWEEN':
      return parseNumberPair_(splitPair_(text), 'A number range').join(',');
    case 'TEXT_LENGTH': {
      const limits = parseNumberPair_(splitPair_(text), 'A text length');
      if (!Number.isInteger(limits[0]) || !Number.isInteger(limits[1]) || limits[0] < 0) {
        throw userError_('A text length needs two whole numbers, for example 1,100.');
      }
      return limits.join(',');
    }
    case 'DATE_BETWEEN': {
      const parts = splitPair_(text);
      parseDatePair_(parts, 'A date range');
      return parts.map(part => String(part).trim()).join(',');
    }
    case 'EMAIL':
      return '';
    case 'CUSTOM_FORMULA':
      if (text.charAt(0) !== '=') throw userError_('A custom formula must start with =, for example =ISNUMBER({cell}).');
      return text;
    default:
      throw userError_('Unsupported template type.');
  }
}

function parseList_(value) {
  const items = Array.isArray(value) ? value : String(value === null || value === undefined ? '' : value).split(',');
  const seen = new Set();
  return items
    .map(item => String(item === null || item === undefined ? '' : item).trim())
    .filter(item => {
      if (!item || seen.has(item)) return false;
      seen.add(item);
      return true;
    });
}

function splitPair_(value) {
  return String(value === null || value === undefined ? '' : value).split(/[,;]/);
}

function parseNumberPair_(parts, label) {
  const numbers = parts.map(part => (part === '' || part === null || part === undefined ? NaN : Number(String(part).trim())));
  if (parts.length !== 2 || !numbers.every(number => isFinite(number))) {
    throw userError_(`${label} needs a minimum and a maximum number, for example 0,100.`);
  }
  if (numbers[0] > numbers[1]) throw userError_(`${label}: the minimum must not be larger than the maximum.`);
  return numbers;
}

function parseDatePair_(parts, label) {
  if (parts.length !== 2) throw userError_(`${label} needs a start and an end date (YYYY-MM-DD).`);
  const dates = parts.map(part => parseDateInput_(part, label));
  if (!dates[0] || !dates[1]) throw userError_(`${label} needs a start and an end date (YYYY-MM-DD).`);
  if (dates[0].getTime() > dates[1].getTime()) throw userError_(`${label}: the start date must be on or before the end date.`);
  return dates;
}

/** Parses YYYY-MM-DD as midnight in the spreadsheet's time zone ('' when blank). */
function parseDateInput_(value, label) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) return '';
  const timeZone = spreadsheetTimeZone_();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Utilities.parseDate(text, timeZone, 'yyyy-MM-dd') : null;
  if (!date || Utilities.formatDate(date, timeZone, 'yyyy-MM-dd') !== text) {
    throw userError_(`${label}: "${text}" is not a valid date (use YYYY-MM-DD).`);
  }
  return date;
}

/** Next sequential ID (TPL007, ...). Never reuses a number, even after rows are deleted. */
function nextId_(prefix, existingIds) {
  const pattern = new RegExp(`^${prefix}(\\d+)$`, 'i');
  let highest = 0;
  existingIds.forEach(id => {
    const match = pattern.exec(String(id).trim());
    if (match) highest = Math.max(highest, Number(match[1]));
  });
  const properties = PropertiesService.getDocumentProperties();
  const key = `ruleguard.lastId.${prefix}`;
  highest = Math.max(highest, Number(properties.getProperty(key)) || 0);
  properties.setProperty(key, String(highest + 1));
  return formatId_(prefix, highest + 1);
}

function formatId_(prefix, number) {
  return prefix + String(number).padStart(3, '0');
}

/** Groups the sheet's validation rules into rectangles of cells that share the same rule. */
function scanValidations_(sheet) {
  const maxRows = sheet.getMaxRows();
  const maxColumns = sheet.getMaxColumns();
  const rows = Math.max(1, Math.min(maxRows, Math.floor(MAX_SCAN_CELLS / maxColumns)));
  const validations = sheet.getRange(1, 1, rows, maxColumns).getDataValidations();
  const timeZone = spreadsheetTimeZone_();
  const signatures = new Map();
  const signatureOf = rule => {
    const key = [String(rule.getCriteriaType()), JSON.stringify(rule.getCriteriaValues().map(value => criteriaText_(value, timeZone))),
      rule.getAllowInvalid(), rule.getHelpText()].join('|');
    if (!signatures.has(key)) signatures.set(key, rule);
    return key;
  };

  // Vertical runs per column, then merge identical runs in neighbouring columns
  const runs = [];
  for (let c = 0; c < maxColumns; c++) {
    let current = null;
    for (let r = 0; r < rows; r++) {
      const rule = validations[r][c];
      const key = rule ? signatureOf(rule) : null;
      if (current && key === current.key && r === current.lastRow + 1) {
        current.lastRow = r;
      } else {
        current = key ? { key: key, firstRow: r, lastRow: r, firstColumn: c, lastColumn: c } : null;
        if (current) runs.push(current);
      }
    }
  }
  const merged = [];
  const openGroups = new Map(); // "signature#firstRow#lastRow#lastColumn" -> group
  const groupKey = (group, lastColumn) => `${group.key}#${group.firstRow}#${group.lastRow}#${lastColumn}`;
  runs.forEach(run => {
    const left = openGroups.get(groupKey(run, run.firstColumn - 1));
    if (left) {
      openGroups.delete(groupKey(left, left.lastColumn));
      left.lastColumn = run.firstColumn;
      openGroups.set(groupKey(left, left.lastColumn), left);
    } else {
      merged.push(run);
      openGroups.set(groupKey(run, run.lastColumn), run);
    }
  });

  const groups = merged.map(group => {
    const rule = signatures.get(group.key);
    const type = String(rule.getCriteriaType());
    const range = sheet.getRange(group.firstRow + 1, group.firstColumn + 1, group.lastRow - group.firstRow + 1,
      group.lastColumn - group.firstColumn + 1);
    return {
      range: range.getA1Notation(),
      type: type,
      label: criteriaLabel_(type),
      description: describeRule_(type, rule.getCriteriaValues(), timeZone),
      allowInvalid: rule.getAllowInvalid(),
      helpText: rule.getHelpText() || '',
      cells: range.getNumRows() * range.getNumColumns()
    };
  });
  return { groups: groups, truncated: rows < maxRows, rows: rows };
}

/** Checks every non-empty cell that has a rule. Custom formulas cannot be evaluated by a script. */
function runAudit_(sheet, limit) {
  const timeZone = spreadsheetTimeZone_();
  const audit = { sheetName: sheet.getName(), violations: [], violationCount: 0, checkedCells: 0, uncheckedCells: 0, ruleCells: 0 };
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (!lastRow || !lastColumn) return audit;

  const range = sheet.getRange(1, 1, lastRow, lastColumn);
  const validations = range.getDataValidations();
  const values = range.getValues();
  const displayValues = range.getDisplayValues();
  const listCache = new Map();
  for (let r = 0; r < lastRow; r++) {
    for (let c = 0; c < lastColumn; c++) {
      const rule = validations[r][c];
      if (!rule) continue;
      audit.ruleCells++;
      const value = values[r][c];
      if (value === '' || value === null) continue;
      const verdict = checkValue_(rule, value, timeZone, listCache);
      if (verdict === null) {
        audit.uncheckedCells++;
        continue;
      }
      audit.checkedCells++;
      if (verdict) continue;
      audit.violationCount++;
      if (audit.violations.length < limit) {
        const type = String(rule.getCriteriaType());
        audit.violations.push({
          cell: columnLetter_(c + 1) + (r + 1),
          value: displayValues[r][c],
          rule: criteriaLabel_(type),
          expected: describeRule_(type, rule.getCriteriaValues(), timeZone)
        });
      }
    }
  }
  return audit;
}

/** true = valid, false = violation, null = this kind of rule cannot be checked by a script */
function checkValue_(rule, value, timeZone, listCache) {
  const type = String(rule.getCriteriaType());
  const args = rule.getCriteriaValues();
  const number = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
  const isNumber = typeof value !== 'boolean' && !isDate_(value) && isFinite(number);
  const day = isDate_(value) ? Utilities.formatDate(value, timeZone, 'yyyy-MM-dd') : null;
  const argDay = index => (isDate_(args[index]) ? Utilities.formatDate(args[index], timeZone, 'yyyy-MM-dd') : null);
  const text = cellText_(value, timeZone).toLowerCase();

  switch (type) {
    case 'VALUE_IN_LIST':
      return listContains_(args[0], value, timeZone);
    case 'VALUE_IN_RANGE': {
      const source = args[0];
      if (!source || typeof source.getValues !== 'function') return null;
      const key = `${source.getSheet().getSheetId()}!${source.getA1Notation()}`;
      if (!listCache.has(key)) listCache.set(key, [].concat.apply([], source.getValues()));
      return listContains_(listCache.get(key), value, timeZone);
    }
    case 'NUMBER_BETWEEN':
      return isNumber && number >= Number(args[0]) && number <= Number(args[1]);
    case 'NUMBER_NOT_BETWEEN':
      return isNumber && (number < Number(args[0]) || number > Number(args[1]));
    case 'NUMBER_EQUAL_TO':
      return isNumber && number === Number(args[0]);
    case 'NUMBER_NOT_EQUAL_TO':
      return isNumber && number !== Number(args[0]);
    case 'NUMBER_GREATER_THAN':
      return isNumber && number > Number(args[0]);
    case 'NUMBER_GREATER_THAN_OR_EQUAL_TO':
      return isNumber && number >= Number(args[0]);
    case 'NUMBER_LESS_THAN':
      return isNumber && number < Number(args[0]);
    case 'NUMBER_LESS_THAN_OR_EQUAL_TO':
      return isNumber && number <= Number(args[0]);
    case 'DATE_IS_VALID_DATE':
      return day !== null;
    case 'DATE_BETWEEN':
      return day !== null && day >= argDay(0) && day <= argDay(1);
    case 'DATE_NOT_BETWEEN':
      return day !== null && (day < argDay(0) || day > argDay(1));
    case 'DATE_EQUAL_TO':
      return day !== null && day === argDay(0);
    case 'DATE_BEFORE':
      return day !== null && day < argDay(0);
    case 'DATE_AFTER':
      return day !== null && day > argDay(0);
    case 'DATE_ON_OR_BEFORE':
      return day !== null && day <= argDay(0);
    case 'DATE_ON_OR_AFTER':
      return day !== null && day >= argDay(0);
    case 'TEXT_CONTAINS':
      return text.indexOf(String(args[0]).toLowerCase()) >= 0;
    case 'TEXT_DOES_NOT_CONTAIN':
      return text.indexOf(String(args[0]).toLowerCase()) < 0;
    case 'TEXT_EQUAL_TO':
      return text === String(args[0]).toLowerCase();
    case 'TEXT_IS_VALID_EMAIL':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
    case 'TEXT_IS_VALID_URL':
      return /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(text.trim());
    case 'CHECKBOX': {
      if (!args.length) return value === true || value === false;
      const allowed = [args[0], args.length > 1 ? args[1] : ''].map(item => cellText_(item, timeZone).toLowerCase());
      return allowed.indexOf(text) >= 0;
    }
    default:
      return null; // CUSTOM_FORMULA and relative-date rules
  }
}

function listContains_(list, value, timeZone) {
  const wanted = cellText_(value, timeZone).toLowerCase();
  return (list || []).some(item => cellText_(item, timeZone).toLowerCase() === wanted);
}

function criteriaLabel_(type) {
  if (type === 'VALUE_IN_LIST') return 'List';
  if (type === 'VALUE_IN_RANGE') return 'List from a range';
  if (type === 'CUSTOM_FORMULA') return 'Custom formula';
  if (type === 'CHECKBOX') return 'Checkbox';
  if (type.indexOf('NUMBER_') === 0) return 'Number';
  if (type.indexOf('DATE_') === 0) return 'Date';
  if (type === 'TEXT_IS_VALID_EMAIL') return 'Email';
  if (type === 'TEXT_IS_VALID_URL') return 'URL';
  if (type.indexOf('TEXT_') === 0) return 'Text';
  return type;
}

function describeRule_(type, args, timeZone) {
  const value = index => criteriaText_(args[index], timeZone);
  const descriptions = {
    VALUE_IN_LIST: () => `One of: ${shorten_(value(0), 150)}`,
    VALUE_IN_RANGE: () => `A value from ${value(0)}`,
    NUMBER_BETWEEN: () => `A number from ${value(0)} to ${value(1)}`,
    NUMBER_NOT_BETWEEN: () => `A number outside ${value(0)} to ${value(1)}`,
    NUMBER_EQUAL_TO: () => `A number equal to ${value(0)}`,
    NUMBER_NOT_EQUAL_TO: () => `A number other than ${value(0)}`,
    NUMBER_GREATER_THAN: () => `A number greater than ${value(0)}`,
    NUMBER_GREATER_THAN_OR_EQUAL_TO: () => `A number of at least ${value(0)}`,
    NUMBER_LESS_THAN: () => `A number less than ${value(0)}`,
    NUMBER_LESS_THAN_OR_EQUAL_TO: () => `A number of at most ${value(0)}`,
    DATE_IS_VALID_DATE: () => 'A valid date',
    DATE_BETWEEN: () => `A date from ${value(0)} to ${value(1)}`,
    DATE_NOT_BETWEEN: () => `A date outside ${value(0)} to ${value(1)}`,
    DATE_EQUAL_TO: () => `The date ${value(0)}`,
    DATE_BEFORE: () => `A date before ${value(0)}`,
    DATE_AFTER: () => `A date after ${value(0)}`,
    DATE_ON_OR_BEFORE: () => `A date on or before ${value(0)}`,
    DATE_ON_OR_AFTER: () => `A date on or after ${value(0)}`,
    TEXT_CONTAINS: () => `Text containing "${value(0)}"`,
    TEXT_DOES_NOT_CONTAIN: () => `Text not containing "${value(0)}"`,
    TEXT_EQUAL_TO: () => `Exactly "${value(0)}"`,
    TEXT_IS_VALID_EMAIL: () => 'A valid email address',
    TEXT_IS_VALID_URL: () => 'A valid URL',
    CHECKBOX: () => (args.length ? `Checkbox (${value(0)}${args.length > 1 ? ` / ${value(1)}` : ''})` : 'Checkbox (TRUE / FALSE)'),
    CUSTOM_FORMULA: () => `Formula ${value(0)} is TRUE`
  };
  return descriptions[type] ? descriptions[type]() : `Rule: ${type}`;
}

function criteriaText_(value, timeZone) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(item => criteriaText_(item, timeZone)).join(', ');
  if (isDate_(value)) return Utilities.formatDate(value, timeZone, 'yyyy-MM-dd');
  if (typeof value === 'object' && typeof value.getA1Notation === 'function') {
    return `'${value.getSheet().getName().replace(/'/g, "''")}'!${value.getA1Notation()}`;
  }
  return String(value);
}

function shorten_(text, length) {
  return text.length > length ? `${text.slice(0, length - 3)}...` : text;
}

function readCascades_() {
  const raw = PropertiesService.getDocumentProperties().getProperty(CASCADE_PROPERTY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function saveCascades_(cascades) {
  PropertiesService.getDocumentProperties().setProperty(CASCADE_PROPERTY, JSON.stringify(cascades));
}

/** Parent value -> unique child values, read from the cascade's source columns. */
function cascadeOptions_(spreadsheet, cascade) {
  const options = new Map();
  const source = spreadsheet.getSheetByName(cascade.sourceSheet);
  if (!source || source.getLastRow() < 2) return options;
  const rows = source.getRange(2, 1, source.getLastRow() - 1, source.getLastColumn()).getValues();
  const timeZone = spreadsheetTimeZone_();
  rows.forEach(row => {
    const parentValue = cellText_(row[cascade.parentColumn - 1], timeZone);
    const childValue = cellText_(row[cascade.childColumn - 1], timeZone);
    if (!parentValue) return;
    if (!options.has(parentValue)) options.set(parentValue, []);
    const children = options.get(parentValue);
    if (childValue && children.indexOf(childValue) < 0) children.push(childValue);
  });
  return options;
}

/**
 * Sets each child cell's dropdown to the child values of the parent value on its row, for the
 * rows of editedRange. With clearInvalid, child values that no longer fit are cleared, and
 * cascades that depend on those child cells are refreshed too (multi-level dropdowns).
 */
function refreshDependentDropdowns_(spreadsheet, editedRange, cascades, clearInvalid, depth) {
  if (depth > 5) return;
  const editedSheetId = editedRange.getSheet().getSheetId();
  cascades.forEach(cascade => {
    const parent = spreadsheet.getRangeByName(cascade.parentName);
    const child = spreadsheet.getRangeByName(cascade.childName);
    if (!parent || !child || parent.getSheet().getSheetId() !== editedSheetId) return;
    const column = parent.getColumn();
    if (column < editedRange.getColumn() || column > editedRange.getLastColumn()) return;
    const first = Math.max(parent.getRow(), editedRange.getRow());
    const last = Math.min(parent.getLastRow(), editedRange.getLastRow());
    if (first > last) return;

    const sheet = parent.getSheet();
    const rows = last - first + 1;
    const timeZone = spreadsheetTimeZone_();
    const options = cascadeOptions_(spreadsheet, cascade);
    const parentValues = sheet.getRange(first, column, rows, 1).getValues();
    const childRange = sheet.getRange(child.getRow() + (first - parent.getRow()), child.getColumn(), rows, 1);
    const childValues = childRange.getValues();
    let cleared = false;

    const rules = parentValues.map((row, i) => {
      const parentValue = cellText_(row[0], timeZone);
      const choices = options.get(parentValue) || [];
      const current = cellText_(childValues[i][0], timeZone);
      if (clearInvalid && current !== '' && choices.indexOf(current) < 0) {
        childValues[i][0] = '';
        cleared = true;
      }
      if (!choices.length) return [null];
      return [SpreadsheetApp.newDataValidation()
        .requireValueInList(choices, true)
        .setAllowInvalid(false)
        .setHelpText(`Choose a ${cascade.childHeader} value for ${parentValue}`)
        .build()];
    });
    childRange.setDataValidations(rules);
    if (cleared) {
      childRange.setValues(childValues);
      refreshDependentDropdowns_(spreadsheet, childRange, cascades, clearInvalid, depth + 1);
    }
  });
}

function rangesOverlap_(a, b) {
  return a.getSheet().getSheetId() === b.getSheet().getSheetId() &&
    a.getRow() <= b.getLastRow() && b.getRow() <= a.getLastRow() &&
    a.getColumn() <= b.getLastColumn() && b.getColumn() <= a.getLastColumn();
}

function cascadeTouches_(spreadsheet, cascade, range) {
  return [cascade.parentName, cascade.childName].some(name => {
    const named = spreadsheet.getRangeByName(name);
    return named && rangesOverlap_(named, range);
  });
}

/**
 * Removes the cascades for which shouldRemove(cascade) is true. Their child cells lose the
 * per-row lists (which would otherwise go stale); parent dropdowns stay. Returns the count.
 */
function removeCascadesWhere_(spreadsheet, shouldRemove) {
  const cascades = readCascades_();
  const removed = cascades.filter(shouldRemove);
  if (!removed.length) return 0;
  const removedChildren = removed.map(cascade => spreadsheet.getRangeByName(cascade.childName)).filter(range => range);
  removedChildren.forEach(range => range.clearDataValidations());
  const remaining = cascades.filter(cascade => removed.indexOf(cascade) < 0);
  removeOrphanedNamedRanges_(spreadsheet, remaining);
  saveCascades_(remaining);
  // A remaining cascade whose parent cells were a removed child range gets its own parent dropdown back
  remaining.forEach(cascade => {
    const parent = spreadsheet.getRangeByName(cascade.parentName);
    if (parent && removedChildren.some(child => rangesOverlap_(child, parent))) {
      applyParentDropdown_(spreadsheet, cascade, remaining);
    }
  });
  return removed.length;
}

/**
 * Gives a cascade's parent cells their dropdown: a fixed list of the parent values or, when the
 * parent cells are themselves the child of another cascade (multi-level), that cascade's
 * per-row lists.
 */
function applyParentDropdown_(spreadsheet, cascade, cascades) {
  const parent = spreadsheet.getRangeByName(cascade.parentName);
  if (!parent) return;
  const upstream = cascades.filter(other => {
    const otherChild = other.id !== cascade.id ? spreadsheet.getRangeByName(other.childName) : null;
    return otherChild && rangesOverlap_(otherChild, parent);
  });
  if (upstream.length) {
    upstream.forEach(other => {
      const otherParent = spreadsheet.getRangeByName(other.parentName);
      if (otherParent) refreshDependentDropdowns_(spreadsheet, otherParent, [other], false, 0);
    });
    return;
  }
  const choices = Array.from(cascadeOptions_(spreadsheet, cascade).keys());
  parent.setDataValidation(choices.length
    ? SpreadsheetApp.newDataValidation()
      .requireValueInList(choices, true)
      .setAllowInvalid(false)
      .setHelpText(`Choose a ${cascade.parentHeader} value`)
      .build()
    : null);
}

/** Removes cascades whose parent or child cells overlap range; returns how many were removed. */
function removeCascadesTouching_(spreadsheet, range) {
  return removeCascadesWhere_(spreadsheet, cascade => cascadeTouches_(spreadsheet, cascade, range));
}

/** Deletes RuleGuard named ranges that no remaining cascade uses. */
function removeOrphanedNamedRanges_(spreadsheet, remaining) {
  const used = new Set();
  remaining.forEach(cascade => {
    used.add(cascade.parentName);
    used.add(cascade.childName);
  });
  spreadsheet.getNamedRanges().forEach(named => {
    const name = named.getName();
    if (/^RuleGuard_(Parent|Child)_\d+$/.test(name) && !used.has(name)) named.remove();
  });
}

/** Dependent dropdowns on a sheet, for the sidebar. */
function describeCascades_(sheet) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheetId = sheet.getSheetId();
  return readCascades_()
    .map(cascade => ({ cascade: cascade, parent: spreadsheet.getRangeByName(cascade.parentName), child: spreadsheet.getRangeByName(cascade.childName) }))
    .filter(item => item.parent && item.child && item.parent.getSheet().getSheetId() === sheetId)
    .map(item => ({
      id: item.cascade.id,
      parentRange: item.parent.getA1Notation(),
      childRange: item.child.getA1Notation(),
      parentHeader: item.cascade.parentHeader,
      childHeader: item.cascade.childHeader,
      source: item.cascade.sourceSheet
    }));
}

function toBoolean_(value, fallback) {
  if (value === true || value === false) return value;
  const text = String(value === null || value === undefined ? '' : value).trim().toLowerCase();
  if (['true', 'yes', 'y', '1'].indexOf(text) >= 0) return true;
  if (['false', 'no', 'n', '0'].indexOf(text) >= 0) return false;
  return fallback;
}

function columnLetter_(columnNumber) {
  let letters = '';
  let n = columnNumber;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/** Text typed by the user is stored as text, never as a formula. */
function asText_(value) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

/** Stored exactly as typed: the apostrophe stops Sheets turning "0,100" into a number. */
function forceText_(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return text === '' ? '' : `'${text}`;
}

function cellText_(value, timeZone) {
  if (value === null || value === undefined) return '';
  if (isDate_(value)) return displayDate_(value, timeZone || spreadsheetTimeZone_());
  return String(value).trim();
}

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime());
}

function displayDate_(value, timeZone) {
  if (isDate_(value)) return Utilities.formatDate(value, timeZone, 'yyyy-MM-dd');
  return value === null || value === undefined ? '' : String(value).trim();
}

function spreadsheetTimeZone_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
}

/**
 * Helper function to include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
