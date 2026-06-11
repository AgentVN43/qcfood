#!/usr/bin/env node

/**
 * Validator Script for Software Factory Specification (spec_template.v1.yaml)
 * 
 * Usage:
 *   node validate.js <path-to-spec.yaml>
 * 
 * Description:
 *   Validates YAML specification against JSON Schema (spec_schema.json)
 *   Performs semantic validation and auto-correction of common issues
 *   Outputs: PASS/FAIL + detailed report
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Ajv = require('ajv');

const SCHEMA_PATH = path.join(__dirname, '../../foundation/spec_schema.json');
const COLORS = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function printError(msg) {
  console.log(`${COLORS.red}✗ ${msg}${COLORS.reset}`);
}

function printSuccess(msg) {
  console.log(`${COLORS.green}✓ ${msg}${COLORS.reset}`);
}

function printWarning(msg) {
  console.log(`${COLORS.yellow}⚠ ${msg}${COLORS.reset}`);
}

function printInfo(msg) {
  console.log(`${COLORS.blue}ℹ ${msg}${COLORS.reset}`);
}

function printSection(title) {
  console.log(`\n${COLORS.cyan}${title}${COLORS.reset}`);
  console.log(`${COLORS.cyan}${'='.repeat(title.length)}${COLORS.reset}`);
}

/**
 * Validate YAML structure against JSON Schema
 */
function validateSchema(spec, schema) {
  const ajv = new Ajv({ allErrors: true, verbose: true, formats: { 'date-time': true } });
  const validate = ajv.compile(schema);
  const valid = validate(spec);

  if (!valid) {
    return {
      valid: false,
      errors: validate.errors.map(err => ({
        path: err.instancePath || 'root',
        message: err.message,
        type: err.keyword,
      })),
    };
  }

  return { valid: true, errors: [] };
}

/**
 * Semantic validation - business logic checks
 */
function validateSemantics(spec) {
  const errors = [];
  const warnings = [];

  // ============ ID Format Validation ============
  // Check 1: Feature IDs format (F001, F002, etc.)
  const featureIds = new Set();
  spec.features?.forEach(f => {
    if (!f.id.match(/^F\d{3}$/)) {
      errors.push(`Feature ${f.id}: ID must match pattern F###`);
    }
    if (featureIds.has(f.id)) {
      errors.push(`Feature ${f.id}: Duplicate ID found`);
    }
    featureIds.add(f.id);
  });

  // Check 2: Data Model IDs format (DM001, DM002, etc.)
  const dmIds = new Set();
  spec.data_models?.forEach(dm => {
    if (!dm.id.match(/^DM\d{3}$/)) {
      errors.push(`Data Model ${dm.id}: ID must match pattern DM###`);
    }
    if (dmIds.has(dm.id)) {
      errors.push(`Data Model ${dm.id}: Duplicate ID found`);
    }
    dmIds.add(dm.id);
  });

  // Check 3: API Contract IDs format (API001, API002, etc.)
  const apiIds = new Set();
  spec.api_contracts?.forEach(api => {
    if (!api.id.match(/^API\d{3}$/)) {
      errors.push(`API Contract ${api.id}: ID must match pattern API###`);
    }
    if (apiIds.has(api.id)) {
      errors.push(`API Contract ${api.id}: Duplicate ID found`);
    }
    apiIds.add(api.id);
  });

  // Check 4: Business Rule IDs format (BR001, BR002, etc.)
  const brIds = new Set();
  spec.business_rules?.forEach(br => {
    if (!br.id.match(/^BR\d{3}$/)) {
      errors.push(`Business Rule ${br.id}: ID must match pattern BR###`);
    }
    if (brIds.has(br.id)) {
      errors.push(`Business Rule ${br.id}: Duplicate ID found`);
    }
    brIds.add(br.id);
  });

  // Check 5: UI Component IDs format (UI001, UI002, etc.)
  const uiIds = new Set();
  spec.ui_components?.forEach(ui => {
    if (!ui.id.match(/^UI\d{3}$/)) {
      errors.push(`UI Component ${ui.id}: ID must match pattern UI###`);
    }
    if (uiIds.has(ui.id)) {
      errors.push(`UI Component ${ui.id}: Duplicate ID found`);
    }
    uiIds.add(ui.id);
  });

  // ============ Naming Conventions ============
  // Check 6: Data model field names should be snake_case
  spec.data_models?.forEach(dm => {
    dm.fields?.forEach(field => {
      if (field.name !== '_id' && !field.name.match(/^[a-z_][a-z0-9_]*$/)) {
        errors.push(`DM ${dm.id} field "${field.name}": Should use snake_case (e.g., created_at, user_id)`);
      }
    });
  });

  // Check 7: Model names should be PascalCase
  spec.data_models?.forEach(dm => {
    if (!dm.name.match(/^[A-Z][a-zA-Z0-9]*$/)) {
      errors.push(`DM ${dm.id}: Model name "${dm.name}" should be PascalCase (e.g., User, TaskItem)`);
    }
  });

  // Check 8: Component names should be PascalCase
  spec.ui_components?.forEach(ui => {
    if (!ui.name.match(/^[A-Z][a-zA-Z0-9]*$/)) {
      errors.push(`UI ${ui.id}: Component name "${ui.name}" should be PascalCase (e.g., UserProfile, TaskList)`);
    }
  });

  // ============ Relationship & Cross-Reference Validation ============
  // Check 9: Data model fields with type "reference" must reference valid data models
  spec.data_models?.forEach(dm => {
    dm.fields?.forEach(field => {
      if (field.type === 'reference' && field.reference) {
        if (!dmIds.has(field.reference)) {
          errors.push(`DM ${dm.id} field "${field.name}": Referenced model ${field.reference} not found`);
        }
      }
    });
  });

  // Check 10: API contract request/response models must exist
  spec.api_contracts?.forEach(api => {
    if (api.request_model && !dmIds.has(api.request_model)) {
      warnings.push(`API ${api.id}: Request model ${api.request_model} not found in data_models`);
    }
    if (api.response_model && !dmIds.has(api.response_model)) {
      warnings.push(`API ${api.id}: Response model ${api.response_model} not found in data_models`);
    }
  });

  // Check 11: Business rules should reference existing features
  spec.business_rules?.forEach(br => {
    if (br.feature_id && !featureIds.has(br.feature_id)) {
      warnings.push(`BR ${br.id}: References non-existent feature ${br.feature_id}`);
    }
  });

  // ============ API Validation ============
  // Check 12: Every feature should ideally have at least one API endpoint
  const featuresWithApi = new Set();
  spec.api_contracts?.forEach(api => {
    if (api.feature_id && featureIds.has(api.feature_id)) {
      featuresWithApi.add(api.feature_id);
    }
  });
  spec.features?.forEach(f => {
    if (!featuresWithApi.has(f.id)) {
      warnings.push(`Feature ${f.id} ("${f.name}"): No API endpoint defined for this feature`);
    }
  });

  // Check 13: API paths should follow /api/v{version}/{resource} pattern
  spec.api_contracts?.forEach(api => {
    if (!api.path.match(/^\/api\/v\d+\/[a-z-]+/)) {
      errors.push(`API ${api.id}: Path "${api.path}" must follow /api/v{version}/{resource} pattern`);
    }
  });

  // Check 14: HTTP methods should be valid
  spec.api_contracts?.forEach(api => {
    const validMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
    if (!validMethods.includes(api.method?.toUpperCase())) {
      errors.push(`API ${api.id}: Invalid HTTP method "${api.method}"`);
    }
  });

  // ============ Priority & Status Validation ============
  // Check 15: Validate priority values
  ['features', 'business_rules'].forEach(section => {
    spec[section]?.forEach(item => {
      if (item.priority && !['high', 'medium', 'low'].includes(item.priority)) {
        errors.push(`${item.id}: Invalid priority "${item.priority}" (must be high/medium/low)`);
      }
    });
  });

  // ============ Completeness Checks ============
  // Check 16: At least 1 feature (required for any project)
  if ((spec.features || []).length < 1) {
    errors.push('Specification must have at least 1 feature');
  }

  // Check 17: At least 1 data model
  if ((spec.data_models || []).length < 1) {
    errors.push('Specification must have at least 1 data model');
  }

  // Check 18: At least 1 API endpoint
  if ((spec.api_contracts || []).length < 1) {
    errors.push('Specification must have at least 1 API endpoint');
  }

  // Check 19: At least 1 UI component
  if ((spec.ui_components || []).length < 1) {
    errors.push('Specification must have at least 1 UI component');
  }

  // Check 20: Business rules are recommended but optional
  if ((spec.business_rules || []).length === 0) {
    warnings.push('No business rules defined. Business rules help clarify logic implementation.');
  }

  // Check 21: Description lengths
  spec.features?.forEach(f => {
    if (!f.description || f.description.length < 10) {
      warnings.push(`Feature ${f.id}: Description is too short or missing`);
    }
  });

  // Check 22: User stories for features
  spec.features?.forEach(f => {
    if (!f.user_story || !f.user_story.includes('As a') || !f.user_story.includes('I want')) {
      warnings.push(`Feature ${f.id}: User story should follow format "As a... I want... so that..."`);
    }
  });

  // Check 23: Acceptance criteria
  spec.features?.forEach(f => {
    if (!f.acceptance_criteria || f.acceptance_criteria.length === 0) {
      warnings.push(`Feature ${f.id}: Should have at least one acceptance criterion`);
    }
  });

  return { errors, warnings };
}

/**
 * Auto-correct common issues
 */
function autoCorrect(spec) {
  const corrected = JSON.parse(JSON.stringify(spec)); // Deep copy
  let correctionCount = 0;

  // Correction 1: Convert model names to PascalCase
  corrected.data_models?.forEach(dm => {
    if (!dm.name.match(/^[A-Z]/)) {
      dm.name = dm.name.charAt(0).toUpperCase() + dm.name.slice(1);
      correctionCount++;
    }
  });

  // Correction 2: Convert field names to snake_case
  corrected.data_models?.forEach(dm => {
    dm.fields?.forEach(field => {
      if (field.name !== '_id' && field.name.match(/[A-Z]/)) {
        field.name = field.name
          .replace(/([A-Z])/g, '_$1')
          .toLowerCase()
          .replace(/^_/, '');
        correctionCount++;
      }
    });
  });

  // Correction 3: Ensure validation_status exists
  if (!corrected.validation_status) {
    corrected.validation_status = {
      is_valid: false,
      errors: [],
      warnings: [],
      validated_at: null,
      validated_by: 'ba-planner',
    };
    correctionCount++;
  }

  return { corrected, correctionCount };
}

/**
 * Main validation function
 */
function validateSpec(specPath) {
  printSection('Software Factory Spec Validator v1.0');

  // Step 1: Check file exists
  if (!fs.existsSync(specPath)) {
    printError(`File not found: ${specPath}`);
    process.exit(1);
  }
  printSuccess(`Found spec file: ${specPath}`);

  // Step 2: Parse YAML
  let spec;
  try {
    const content = fs.readFileSync(specPath, 'utf8');
    spec = yaml.load(content);
    printSuccess('YAML parsed successfully');
  } catch (err) {
    printError(`Failed to parse YAML: ${err.message}`);
    process.exit(1);
  }

  // Step 3: Load schema
  let schema;
  try {
    const schemaContent = fs.readFileSync(SCHEMA_PATH, 'utf8');
    schema = JSON.parse(schemaContent);
    printSuccess('Schema loaded successfully');
  } catch (err) {
    printError(`Failed to load schema: ${err.message}`);
    process.exit(1);
  }

  // Step 4: Auto-correct
  const { corrected, correctionCount } = autoCorrect(spec);
  if (correctionCount > 0) {
    printWarning(`Auto-corrected ${correctionCount} issues`);
    spec = corrected;
  }

  // Step 5: Schema validation
  printSection('Schema Validation');
  const schemaResult = validateSchema(spec, schema);
  if (!schemaResult.valid) {
    schemaResult.errors.forEach(err => {
      printError(`${err.path}: ${err.message}`);
    });
  } else {
    printSuccess('Schema validation passed');
  }

  // Step 6: Semantic validation
  printSection('Semantic Validation');
  const { errors: semErrors, warnings: semWarnings } = validateSemantics(spec);
  if (semErrors.length > 0) {
    semErrors.forEach(err => printError(err));
  }
  if (semWarnings.length > 0) {
    semWarnings.forEach(warn => printWarning(warn));
  }
  if (semErrors.length === 0 && semWarnings.length === 0) {
    printSuccess('Semantic validation passed');
  }

  // Step 7: Summary
  printSection('Validation Summary');
  const totalErrors = schemaResult.errors.length + semErrors.length;
  const isValid = totalErrors === 0;

  if (isValid) {
    printSuccess(`✓ VALIDATION PASSED`);
    console.log(`
${COLORS.green}Specification is valid and ready for use!${COLORS.reset}
  - Features: ${spec.features?.length || 0}
  - Data Models: ${spec.data_models?.length || 0}
  - API Endpoints: ${spec.api_contracts?.length || 0}
  - Business Rules: ${spec.business_rules?.length || 0}
  - UI Components: ${spec.ui_components?.length || 0}
`);

    // Update validation_status in spec
    spec.validation_status = {
      is_valid: true,
      errors: [],
      warnings: semWarnings,
      validated_at: new Date().toISOString(),
      validated_by: 'ba-planner',
    };

    // Save corrected spec back to file
    const correctedYaml = yaml.dump(spec, { lineWidth: 120 });
    fs.writeFileSync(specPath, correctedYaml, 'utf8');
    printSuccess('Updated spec file with validation status');

    process.exit(0);
  } else {
    printError(`✗ VALIDATION FAILED - ${totalErrors} error(s)`);
    spec.validation_status = {
      is_valid: false,
      errors: [...schemaResult.errors, ...semErrors].map(e => e.message || JSON.stringify(e)),
      warnings: semWarnings,
      validated_at: new Date().toISOString(),
      validated_by: 'ba-planner',
    };

    const correctedYaml = yaml.dump(spec, { lineWidth: 120 });
    fs.writeFileSync(specPath, correctedYaml, 'utf8');

    process.exit(1);
  }
}

// CLI entry point
const specPath = process.argv[2];
if (!specPath) {
  console.log(`${COLORS.yellow}Usage: node validate.js <path-to-spec.yaml>${COLORS.reset}`);
  process.exit(1);
}

validateSpec(specPath);
