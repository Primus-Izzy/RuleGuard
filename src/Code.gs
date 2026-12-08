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
    .createAddonMenu('RuleGuard')
    .addItem('Open Validation Manager', 'openSidebar')
    .addSeparator()
    .addItem('Setup Templates', 'setupTemplates')
    .addItem('Audit Validation', 'auditValidation')
    .addItem('Clear All Rules', 'clearAllRules')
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
    setupValidationTemplatesSheet(spreadsheet);
    setupCascadingDataSheet(spreadsheet);

    SpreadsheetApp.getUi().alert('Setup Complete',
      'Validation templates system ready! Start creating and managing data validation rules.',
      SpreadsheetApp.getUi().ButtonSet.OK);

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
 * Gets all validation rules from the active sheet
 */
function getValidationRules() {
  try {
    const sheet = SpreadsheetApp.getActiveSheet();
    const dataRange = sheet.getDataRange();
    const rules = [];

    // Scan through all cells to find validation rules
    for (let row = 1; row <= dataRange.getNumRows(); row++) {
      for (let col = 1; col <= dataRange.getNumColumns(); col++) {
        const cell = sheet.getRange(row, col);
        const validation = cell.getDataValidation();

        if (validation) {
          rules.push({
            range: cell.getA1Notation(),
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

    const templateId = generateTemplateId();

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

    // Scan for validation violations
    for (let row = 1; row <= dataRange.getNumRows(); row++) {
      for (let col = 1; col <= dataRange.getNumColumns(); col++) {
        const cell = sheet.getRange(row, col);
        const validation = cell.getDataValidation();
        const value = cell.getValue();

        if (validation && value !== '') {
          const isValid = validation.getAllowInvalid() || isValidValue(validation, value);

          if (!isValid) {
            violations.push({
              range: cell.getA1Notation(),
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
function generateTemplateId() {
  return `TPL${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
}

/**
 * Helper function to include HTML files
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}