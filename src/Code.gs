/**
 * RuleGuard - Advanced data validation management
 * Author: Isreal Oyarinde
 */

/**
 * Creates menu when add-on is installed
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Creates custom menu in the spreadsheet
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createAddonMenu()
    .addItem('Open Validation Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Templates', 'setupTemplates')
    .addItem('Audit Validation', 'auditValidationFromMenu')
    .addItem('Clear All Rules', 'clearAllRulesFromMenu')
    .addItem('Help', 'showHelp')
    .addToUi();
}

/**
 * Opens the RuleGuard sidebar
 */
function openSidebar() {
  const html = HtmlService.createTemplateFromFile('sidebar')
    .evaluate()
    .setTitle('RuleGuard')
    .setWidth(400);

  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Shows help dialog
 */
function showHelp() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('RuleGuard Help',
    'RuleGuard manages data validation rules:\\n\\n' +
    '• Create and manage validation rules\\n' +
    '• Apply reusable templates\\n' +
    '• Set up cascading dropdowns\\n' +
    '• Audit validation compliance\\n' +
    '• Centralized rule management\\n\\n' +
    'Use "Setup Templates" to initialize validation templates.',
    ui.ButtonSet.OK);
}

/**
 * Sets up validation templates sheet
 */
function setupTemplates() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    const confirmation = confirmDestructiveSetup_(spreadsheet,
      ['Validation Templates', 'Cascading Data']);
    if (!confirmation.proceed) {
      return { success: false, cancelled: true, error: confirmation.message, message: confirmation.message };
    }

    setupValidationTemplatesSheet(spreadsheet);
    setupCascadingDataSheet(spreadsheet);

    const ui = getUiSafe_();
    if (ui) {
      ui.alert('Setup Complete',
        'Validation templates system ready! Start creating and managing data validation rules.',
        ui.ButtonSet.OK);
    }

    return { success: true, message: 'Validation templates setup completed' };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Sets up validation templates sheet
 */
function setupValidationTemplatesSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Validation Templates');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Validation Templates');
  }

  const headers = [
    'Template ID', 'Template Name', 'Validation Type', 'Criteria', 'Values',
    'Allow Invalid', 'Show Dropdown', 'Help Text', 'Error Text', 'Created Date'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#673ab7');
  sheet.getRange(1, 1, 1, headers.length).setFontColor('white');

  // Add sample templates
  const sampleTemplates = [
    [
      'TPL001', 'Priority Levels', 'LIST_OF_ITEMS', 'VALUE_IN_LIST',
      'Low,Medium,High,Critical', false, true, 'Select priority level',
      'Please select a valid priority level', new Date()
    ],
    [
      'TPL002', 'Email Format', 'CUSTOM_FORMULA', 'CUSTOM_FORMULA',
      '=ISEMAIL(A1)', false, false, 'Enter a valid email address',
      'Invalid email format', new Date()
    ],
    [
      'TPL003', 'Percentage Range', 'NUMBER_BETWEEN', 'VALUE_BETWEEN',
      '0,100', false, false, 'Enter percentage (0-100)',
      'Value must be between 0 and 100', new Date()
    ],
    [
      'TPL004', 'Date Range Current Year', 'DATE_BETWEEN', 'DATE_BETWEEN',
      '2024-01-01,2024-12-31', false, false, 'Enter date in current year',
      'Date must be in current year', new Date()
    ],
    [
      'TPL005', 'Status Options', 'LIST_OF_ITEMS', 'VALUE_IN_LIST',
      'Active,Inactive,Pending,Completed', false, true, 'Select status',
      'Please select a valid status', new Date()
    ]
  ];

  sheet.getRange(2, 1, sampleTemplates.length, headers.length).setValues(sampleTemplates);
  sheet.getRange(2, 10, 100, 1).setNumberFormat('mm/dd/yyyy'); // Created Date

  sheet.autoResizeColumns(1, headers.length);
}

/**
 * Sets up cascading data sheet for dependent dropdowns
 */
function setupCascadingDataSheet(spreadsheet) {
  let sheet;
  try {
    sheet = spreadsheet.getSheetByName('Cascading Data');
    sheet.clear();
  } catch (e) {
    sheet = spreadsheet.insertSheet('Cascading Data');
  }

  // Set up sample cascading data structure
  sheet.getRange(1, 1).setValue('Countries');
  sheet.getRange(1, 2).setValue('Cities');
  sheet.getRange(1, 3).setValue('Departments');
  sheet.getRange(1, 4).setValue('Positions');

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

  // Create named ranges for easier access
  const countries = [...new Set(cascadingData.map(row => row[0]))];
  sheet.getRange(1, 6).setValue('Country List');
  sheet.getRange(2, 6, countries.length, 1).setValues(countries.map(c => [c]));

  sheet.autoResizeColumns(1, 6);
}

/**
 * Converts a 1-based column index to its letter form (handles columns past Z)
 */
function columnToLetter_(col) {
  let letter = '';
  let remaining = col;
  while (remaining > 0) {
    const mod = (remaining - 1) % 26;
    letter = String.fromCharCode(65 + mod) + letter;
    remaining = Math.floor((remaining - 1) / 26);
  }
  return letter;
}

/**
 * Builds A1 notation from 1-based row/column indexes without a Sheets API call
 */
function toA1Notation_(row, col) {
  return columnToLetter_(col) + row;
}

/**
 * Gets all validation rules from the active sheet
 */
function getValidationRules() {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const dataRange = sheet.getDataRange();
    const rules = [];

    // Batch-read every validation in one API call rather than one call per cell
    const validations = dataRange.getDataValidations();
    const startRow = dataRange.getRow();
    const startCol = dataRange.getColumn();

    for (let row = 0; row < validations.length; row++) {
      for (let col = 0; col < validations[row].length; col++) {
        const validation = validations[row][col];

        if (validation) {
          rules.push({
            range: toA1Notation_(startRow + row, startCol + col),
            type: validation.getCriteriaType().toString(),
            allowInvalid: validation.getAllowInvalid(),
            helpText: validation.getHelpText(),
            errorText: validation.getErrorText()
          });
        }
      }
    }

    return { success: true, rules: rules, sheetName: sheet.getName() };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets all validation templates
 */
function getValidationTemplates() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Validation Templates');

    if (!sheet) {
      return { success: false, error: 'Validation Templates sheet not found. Please setup templates first.' };
    }

    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, templates: [] };
    }

    const headers = data[0];
    const templates = data.slice(1)
      .filter(row => row[0])
      .map(row => {
        const template = {};
        headers.forEach((header, index) => {
          template[header] = row[index];
        });
        return template;
      });

    return { success: true, templates: templates };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Creates a new validation template
 */
function createValidationTemplate(templateData) {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName('Validation Templates');

    if (!sheet) {
      return { success: false, error: 'Validation Templates sheet not found. Please setup templates first.' };
    }

    const templateId = generateTemplateId(sheet);

    const templateRecord = [
      templateId,
      templateData.name,
      templateData.validationType,
      templateData.criteria,
      templateData.values,
      templateData.allowInvalid || false,
      templateData.showDropdown || false,
      templateData.helpText || '',
      templateData.errorText || '',
      new Date()
    ];

    sheet.appendRow(templateRecord);

    return { success: true, templateId: templateId, message: `Template "${templateData.name}" created successfully` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Applies a validation template to a range
 */
function applyValidationTemplate(templateId, range) {
  try {
    const templatesResult = getValidationTemplates();
    if (!templatesResult.success) {
      return templatesResult;
    }

    const template = templatesResult.templates.find(t => t['Template ID'] === templateId);
    if (!template) {
      return { success: false, error: 'Template not found' };
    }

    const sheet = SpreadsheetApp.getActiveSheet();
    const targetRange = sheet.getRange(range);

    let validationBuilder;

    switch (template['Validation Type']) {
      case 'LIST_OF_ITEMS':
        const values = template.Values.split(',').map(v => v.trim());
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireValueInList(values);
        break;

      case 'NUMBER_BETWEEN':
        const numberRange = template.Values.split(',').map(v => parseFloat(v.trim()));
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireNumberBetween(numberRange[0], numberRange[1]);
        break;

      case 'DATE_BETWEEN':
        const dateRange = template.Values.split(',').map(v => new Date(v.trim()));
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireDateBetween(dateRange[0], dateRange[1]);
        break;

      case 'CUSTOM_FORMULA':
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireFormulaSatisfied(template.Values);
        break;

      case 'TEXT_LENGTH':
        const lengthRange = template.Values.split(',').map(v => parseInt(v.trim()));
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireTextLengthBetween(lengthRange[0], lengthRange[1]);
        break;

      default:
        return { success: false, error: 'Unsupported validation type' };
    }

    if (template['Help Text']) {
      validationBuilder.setHelpText(template['Help Text']);
    }

    if (template['Error Text']) {
      validationBuilder.setErrorText(template['Error Text']);
    }

    validationBuilder.setAllowInvalid(template['Allow Invalid']);

    const validation = validationBuilder.build();
    targetRange.setDataValidation(validation);

    return { success: true, message: `Template applied to range ${range}` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Creates a cascading dropdown setup
 */
function createCascadingDropdown(parentRange, childRange, parentColumn, childColumn) {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const cascadingSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Cascading Data');

    if (!cascadingSheet) {
      return { success: false, error: 'Cascading Data sheet not found. Please setup templates first.' };
    }

    // Set up parent dropdown (e.g., Countries)
    const parentData = cascadingSheet.getRange(2, parentColumn, 100, 1).getValues()
      .filter(row => row[0])
      .map(row => row[0]);
    const uniqueParentData = [...new Set(parentData)];

    const parentValidation = SpreadsheetApp.newDataValidation()
      .requireValueInList(uniqueParentData)
      .setAllowInvalid(false)
      .build();

    sheet.getRange(parentRange).setDataValidation(parentValidation);

    // Set up child dropdown with dependent validation
    // This is a simplified approach - in practice, you'd use onEdit triggers for dynamic updates
    const childValidation = SpreadsheetApp.newDataValidation()
      .requireValueInList(['Select parent first'])
      .setAllowInvalid(false)
      .setHelpText('This list will update based on your selection above')
      .build();

    sheet.getRange(childRange).setDataValidation(childValidation);

    return { success: true, message: 'Cascading dropdown created successfully' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Audits validation rules in the current sheet
 */
function auditValidation() {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const dataRange = sheet.getDataRange();
    const violations = [];

    // Batch-read validations and values: two API calls total, not two per cell
    const validations = dataRange.getDataValidations();
    const values = dataRange.getValues();
    const startRow = dataRange.getRow();
    const startCol = dataRange.getColumn();

    // Scan for validation violations
    for (let row = 0; row < validations.length; row++) {
      for (let col = 0; col < validations[row].length; col++) {
        const validation = validations[row][col];
        const value = values[row][col];

        if (validation && value !== '') {
          const isValid = validation.getAllowInvalid() || isValidValue(validation, value);

          if (!isValid) {
            violations.push({
              range: toA1Notation_(startRow + row, startCol + col),
              value: value,
              expected: getExpectedFormat(validation),
              errorText: validation.getErrorText()
            });
          }
        }
      }
    }

    return { success: true, violations: violations, sheetName: sheet.getName() };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Helper function to validate a value against validation rules
 */
function isValidValue(validation, value) {
  try {
    const criteriaType = validation.getCriteriaType();
    const criteriaValues = validation.getCriteriaValues();

    switch (criteriaType) {
      case SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST:
        return criteriaValues[0].includes(value);

      case SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE:
        // This would require more complex validation
        return true;

      case SpreadsheetApp.DataValidationCriteria.NUMBER_BETWEEN:
        const num = parseFloat(value);
        return num >= criteriaValues[0] && num <= criteriaValues[1];

      case SpreadsheetApp.DataValidationCriteria.DATE_BETWEEN:
        const date = new Date(value);
        return date >= criteriaValues[0] && date <= criteriaValues[1];

      default:
        return true; // Assume valid for unsupported types
    }
  } catch (e) {
    return false;
  }
}

/**
 * Helper function to get expected format description
 */
function getExpectedFormat(validation) {
  const criteriaType = validation.getCriteriaType();
  const criteriaValues = validation.getCriteriaValues();

  switch (criteriaType) {
    case SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST:
      return `One of: ${criteriaValues[0].join(', ')}`;

    case SpreadsheetApp.DataValidationCriteria.NUMBER_BETWEEN:
      return `Number between ${criteriaValues[0]} and ${criteriaValues[1]}`;

    case SpreadsheetApp.DataValidationCriteria.DATE_BETWEEN:
      return `Date between ${criteriaValues[0].toDateString()} and ${criteriaValues[1].toDateString()}`;

    default:
      return 'Valid format required';
  }
}

/**
 * Removes validation from a range
 */
function removeValidation(range) {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const targetRange = sheet.getRange(range);
    targetRange.clearDataValidations();

    return { success: true, message: `Validation removed from range ${range}` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Menu entry point for clearing all rules.
 * The sidebar confirms client-side before calling clearAllRules; the menu has no such
 * step, so it must confirm here before wiping every validation rule on the sheet.
 */
function clearAllRulesFromMenu() {
  const ui = SpreadsheetApp.getUi();

  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const response = ui.alert(
      'Clear All Rules',
      `This will permanently remove ALL data validation rules from "${sheet.getName()}". ` +
      'This cannot be undone from RuleGuard.\n\nContinue?',
      ui.ButtonSet.YES_NO);

    if (response !== ui.Button.YES) {
      return { success: false, cancelled: true, message: 'Clear all rules cancelled' };
    }

    return clearAllRules();

  } catch (error) {
    ui.alert('Error', 'Failed to clear validation rules: ' + error.toString(), ui.ButtonSet.OK);
    return { success: false, error: error.toString() };
  }
}

/**
 * Clears all validation rules from the current sheet
 */
function clearAllRules() {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    sheet.getDataRange().clearDataValidations();

    SpreadsheetApp.getUi().alert('Rules Cleared',
      `All validation rules have been removed from ${sheet.getName()}.`,
      SpreadsheetApp.getUi().ButtonSet.OK);

    return { success: true, message: 'All validation rules cleared' };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Gets unique values from a column for creating dropdowns
 */
function getUniqueValues(range) {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const dataRange = sheet.getRange(range);
    const values = dataRange.getValues().flat().filter(v => v !== '');
    const uniqueValues = [...new Set(values)];

    return { success: true, values: uniqueValues };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Creates a simple validation rule
 */
function createSimpleValidation(range, type, options) {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const targetRange = sheet.getRange(range);
    let validationBuilder;

    switch (type) {
      case 'list':
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireValueInList(options.values)
          .setAllowInvalid(false);
        break;

      case 'number':
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireNumberBetween(options.min, options.max)
          .setAllowInvalid(false);
        break;

      case 'date':
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireDateBetween(new Date(options.startDate), new Date(options.endDate))
          .setAllowInvalid(false);
        break;

      case 'email':
        validationBuilder = SpreadsheetApp.newDataValidation()
          .requireFormulaSatisfied('=ISEMAIL(' + range.split(':')[0] + ')')
          .setAllowInvalid(false);
        break;

      default:
        return { success: false, error: 'Unsupported validation type' };
    }

    if (options.helpText) {
      validationBuilder.setHelpText(options.helpText);
    }

    if (options.errorText) {
      validationBuilder.setErrorText(options.errorText);
    }

    const validation = validationBuilder.build();
    targetRange.setDataValidation(validation);

    return { success: true, message: `Validation applied to range ${range}` };

  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

/**
 * Helper functions
 */
/**
 * Returns the next sequential record ID for a sheet.
 * Takes the highest suffix already present in the ID column and the highest
 * ever issued (persisted in document properties), then adds one — so an ID
 * is never reused, even after rows are deleted.
 */
function nextRecordId_(sheet, prefix, padding) {
  let max = 0;

  if (sheet && sheet.getLastRow() > 1) {
    const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < values.length; i++) {
      const id = String(values[i][0] || '');
      if (id.indexOf(prefix) === 0) {
        const n = parseInt(id.substring(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    }
  }

  const props = PropertiesService.getDocumentProperties();
  const key = 'RULEGUARD_SEQ_' + prefix;
  const issued = parseInt(props.getProperty(key) || '0', 10);
  if (!isNaN(issued) && issued > max) max = issued;

  const next = max + 1;
  props.setProperty(key, String(next));

  return prefix + String(next).padStart(padding, '0');
}

function generateTemplateId(sheet) {
  return nextRecordId_(sheet, 'TPL', 3);
}

/**
 * Returns the spreadsheet UI, or null when there is no UI context
 * (installable triggers, API executions). Callers must treat null as
 * "cannot ask the user".
 */
function getUiSafe_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    return null;
  }
}

/**
 * Guards setup routines that rebuild sheets from scratch.
 * Returns { proceed: boolean, message: string }. Setup is silent on first
 * run (nothing to lose). When sheets already hold data the user must
 * confirm; without a UI context we never destroy data.
 */
function confirmDestructiveSetup_(spreadsheet, sheetNames) {
  const populated = [];

  sheetNames.forEach(function(name) {
    const sheet = spreadsheet.getSheetByName(name);
    if (!sheet) return;
    const rows = sheet.getLastRow() - 1;
    if (rows > 0) {
      populated.push('• ' + name + ' — ' + rows + ' row' + (rows === 1 ? '' : 's'));
    }
  });

  if (populated.length === 0) {
    return { proceed: true, message: '' };
  }

  const ui = getUiSafe_();
  if (!ui) {
    return {
      proceed: false,
      message: 'Setup aborted: existing data was found and there is no UI ' +
        'available to confirm erasing it. Run Setup from the RuleGuard menu.'
    };
  }

  const response = ui.alert('Existing data will be erased',
    'Setup rebuilds these sheets from scratch. The following data will be ' +
    'permanently erased and replaced with sample rows:\n\n' +
    populated.join('\n') +
    '\n\nThis cannot be undone. Continue?',
    ui.ButtonSet.YES_NO);

  if (response !== ui.Button.YES) {
    return { proceed: false, message: 'Setup cancelled. No data was changed.' };
  }

  return { proceed: true, message: '' };
}

/**
 * Helper function to include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Menu wrapper for auditValidation.
 *
 * auditValidation is a sidebar API function: it hands a result object back to
 * google.script.run. Wired straight to a menu item that object went nowhere,
 * so clicking "Audit Validation" did nothing the user could see, including
 * when it failed. This reports the outcome either way.
 */
function auditValidationFromMenu() {
  var ui = SpreadsheetApp.getUi();
  var result;

  try {
    result = auditValidation();
  } catch (error) {
    ui.alert('Audit Validation', 'That did not finish: ' + (error && error.message ? error.message : error), ui.ButtonSet.OK);
    return;
  }

  // A declined confirmation is the user's own answer, not something to report back at them.
  if (result && result.cancelled) return;

  if (result && result.success === false) {
    ui.alert('Audit Validation', String(result.error || result.message || 'That did not complete.'), ui.ButtonSet.OK);
    return;
  }

  var note = result && (result.message || result.summary);
  ui.alert('Audit Validation', String(note || 'Done.'), ui.ButtonSet.OK);
}
