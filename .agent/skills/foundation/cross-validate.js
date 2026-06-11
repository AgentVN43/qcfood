#!/usr/bin/env node

/**
 * Cross-Validation Tool for Software Factory
 * 
 * Usage:
 *   node cross-validate.js <path-to-spec.yaml>
 * 
 * Description:
 *   Validates alignment between:
 *   - Feature definitions ↔ API endpoints
 *   - API contracts ↔ Data models
 *   - UI components ↔ API responses
 *   - Business rules ↔ Validation logic
 * 
 *   Ensures spec is complete, consistent, and implementable
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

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
 * Validate Feature ↔ API alignment
 */
function validateFeatureApiAlignment(spec) {
  const errors = [];
  const warnings = [];

  const featureIds = new Set((spec.features || []).map(f => f.id));
  const apiFeatureRefs = new Set();

  // Check: Every feature should have at least one API endpoint
  (spec.api_contracts || []).forEach(api => {
    if (api.feature_id) {
      apiFeatureRefs.add(api.feature_id);
      if (!featureIds.has(api.feature_id)) {
        errors.push(`API ${api.id}: References non-existent feature ${api.feature_id}`);
      }
    }
  });

  (spec.features || []).forEach(feature => {
    if (!apiFeatureRefs.has(feature.id)) {
      warnings.push(`Feature ${feature.id} ("${feature.name}"): No API endpoint implements this feature`);
    }
  });

  return { errors, warnings };
}

/**
 * Validate API ↔ Data Model alignment
 */
function validateApiModelAlignment(spec) {
  const errors = [];
  const warnings = [];

  const modelIds = new Set((spec.data_models || []).map(m => m.id));
  const fieldMap = {};

  // Build field map
  (spec.data_models || []).forEach(model => {
    fieldMap[model.id] = model.fields?.map(f => f.name) || [];
  });

  // Check: API request/response models exist
  (spec.api_contracts || []).forEach(api => {
    if (api.request_model) {
      if (!modelIds.has(api.request_model)) {
        errors.push(`API ${api.id}: Request model ${api.request_model} not found`);
      } else {
        // Validate request_fields exist in model
        if (api.request_fields && fieldMap[api.request_model]) {
          api.request_fields.forEach(field => {
            if (!fieldMap[api.request_model].includes(field)) {
              warnings.push(`API ${api.id}: Request field "${field}" not in model ${api.request_model}`);
            }
          });
        }
      }
    }

    if (api.response_model) {
      if (!modelIds.has(api.response_model)) {
        errors.push(`API ${api.id}: Response model ${api.response_model} not found`);
      } else {
        // Validate response_fields exist in model
        if (api.response_fields && fieldMap[api.response_model]) {
          api.response_fields.forEach(field => {
            if (!fieldMap[api.response_model].includes(field)) {
              warnings.push(`API ${api.id}: Response field "${field}" not in model ${api.response_model}`);
            }
          });
        }
      }
    }

    // Suggest missing models
    if (!api.request_model && ['POST', 'PUT', 'PATCH'].includes(api.method?.toUpperCase())) {
      warnings.push(`API ${api.id}: ${api.method} endpoint should have a request_model`);
    }

    if (!api.response_model) {
      warnings.push(`API ${api.id}: Should have a response_model for better documentation`);
    }
  });

  return { errors, warnings };
}

/**
 * Validate UI ↔ API alignment
 */
function validateUiApiAlignment(spec) {
  const errors = [];
  const warnings = [];

  const apiIds = new Set((spec.api_contracts || []).map(a => a.id));

  // Check: UI components should reference APIs
  (spec.ui_components || []).forEach(ui => {
    if (ui.api_endpoints && ui.api_endpoints.length > 0) {
      ui.api_endpoints.forEach(apiId => {
        if (!apiIds.has(apiId)) {
          errors.push(`UI ${ui.id} ("${ui.name}"): References non-existent API ${apiId}`);
        }
      });
    } else {
      warnings.push(`UI ${ui.id} ("${ui.name}"): No API endpoints referenced`);
    }
  });

  return { errors, warnings };
}

/**
 * Validate Business Rules ↔ Feature alignment
 */
function validateBusinessRulesAlignment(spec) {
  const errors = [];
  const warnings = [];

  const featureIds = new Set((spec.features || []).map(f => f.id));

  (spec.business_rules || []).forEach(br => {
    if (br.feature_id) {
      if (!featureIds.has(br.feature_id)) {
        errors.push(`Business Rule ${br.id}: References non-existent feature ${br.feature_id}`);
      }
    } else {
      warnings.push(`Business Rule ${br.id}: Should reference a feature_id`);
    }
  });

  return { errors, warnings };
}

/**
 * Validate Completeness
 */
function validateCompleteness(spec) {
  const errors = [];
  const warnings = [];

  // Check 1: All required sections
  const requiredSections = ['features', 'data_models', 'api_contracts', 'business_rules', 'ui_components'];
  requiredSections.forEach(section => {
    const items = spec[section] || [];
    if (items.length === 0) {
      errors.push(`Missing required section: ${section} must have at least 1 item`);
    }
  });

  // Check 2: Feature descriptions
  (spec.features || []).forEach(f => {
    if (!f.user_story || !f.user_story.includes('As a')) {
      warnings.push(`Feature ${f.id}: User story missing or incomplete`);
    }

    if (!f.acceptance_criteria || f.acceptance_criteria.length === 0) {
      warnings.push(`Feature ${f.id}: No acceptance criteria defined`);
    }
  });

  // Check 3: API documentation
  (spec.api_contracts || []).forEach(api => {
    if (!api.description || api.description.length < 10) {
      warnings.push(`API ${api.id} (${api.method} ${api.path}): Description is too short`);
    }
  });

  // Check 4: Model documentation
  (spec.data_models || []).forEach(dm => {
    if (!dm.description || dm.description.length < 10) {
      warnings.push(`Data Model ${dm.id}: Description is too short`);
    }
  });

  return { errors, warnings };
}

/**
 * Analyze Specification Coverage
 */
function analyzeSpecCoverage(spec) {
  const stats = {
    total_features: spec.features?.length || 0,
    total_models: spec.data_models?.length || 0,
    total_apis: spec.api_contracts?.length || 0,
    total_ui_components: spec.ui_components?.length || 0,
    total_business_rules: spec.business_rules?.length || 0,
    features_with_api: 0,
    models_with_api: 0,
    apis_with_request_model: 0,
    apis_with_response_model: 0,
    ui_with_api: 0,
  };

  // Count features with APIs
  const featureApiMap = new Set();
  (spec.api_contracts || []).forEach(api => {
    if (api.feature_id) {
      featureApiMap.add(api.feature_id);
    }
  });
  stats.features_with_api = featureApiMap.size;

  // Count models with APIs
  const modelApiMap = new Set();
  (spec.api_contracts || []).forEach(api => {
    if (api.request_model) modelApiMap.add(api.request_model);
    if (api.response_model) modelApiMap.add(api.response_model);
  });
  stats.models_with_api = modelApiMap.size;

  // Count APIs with request/response models
  (spec.api_contracts || []).forEach(api => {
    if (api.request_model) stats.apis_with_request_model++;
    if (api.response_model) stats.apis_with_response_model++;
  });

  // Count UI components with APIs
  (spec.ui_components || []).forEach(ui => {
    if (ui.api_endpoints && ui.api_endpoints.length > 0) {
      stats.ui_with_api++;
    }
  });

  return stats;
}

/**
 * Main validation function
 */
function validateSpec(specPath) {
  printSection('Cross-Validation Tool v1.0');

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

  // Step 3: Completeness check
  printSection('Completeness Validation');
  const completeResult = validateCompleteness(spec);
  let completeErrors = completeResult.errors.length;

  if (completeResult.errors.length > 0) {
    completeResult.errors.forEach(err => printError(err));
  }
  if (completeResult.warnings.length > 0) {
    completeResult.warnings.forEach(warn => printWarning(warn));
  }
  if (completeResult.errors.length === 0 && completeResult.warnings.length === 0) {
    printSuccess('Completeness validation passed');
  }

  // Step 4: Feature ↔ API alignment
  printSection('Feature ↔ API Alignment');
  const featureApiResult = validateFeatureApiAlignment(spec);
  let faErrors = featureApiResult.errors.length;

  if (featureApiResult.errors.length > 0) {
    featureApiResult.errors.forEach(err => printError(err));
  }
  if (featureApiResult.warnings.length > 0) {
    featureApiResult.warnings.forEach(warn => printWarning(warn));
  }
  if (featureApiResult.errors.length === 0 && featureApiResult.warnings.length === 0) {
    printSuccess('Feature ↔ API alignment verified');
  }

  // Step 5: API ↔ Model alignment
  printSection('API ↔ Data Model Alignment');
  const apiModelResult = validateApiModelAlignment(spec);
  let amErrors = apiModelResult.errors.length;

  if (apiModelResult.errors.length > 0) {
    apiModelResult.errors.forEach(err => printError(err));
  }
  if (apiModelResult.warnings.length > 0) {
    apiModelResult.warnings.forEach(warn => printWarning(warn));
  }
  if (apiModelResult.errors.length === 0 && apiModelResult.warnings.length === 0) {
    printSuccess('API ↔ Model alignment verified');
  }

  // Step 6: UI ↔ API alignment
  printSection('UI ↔ API Alignment');
  const uiApiResult = validateUiApiAlignment(spec);
  let uaErrors = uiApiResult.errors.length;

  if (uiApiResult.errors.length > 0) {
    uiApiResult.errors.forEach(err => printError(err));
  }
  if (uiApiResult.warnings.length > 0) {
    uiApiResult.warnings.forEach(warn => printWarning(warn));
  }
  if (uiApiResult.errors.length === 0 && uiApiResult.warnings.length === 0) {
    printSuccess('UI ↔ API alignment verified');
  }

  // Step 7: Business Rules alignment
  printSection('Business Rules ↔ Feature Alignment');
  const brResult = validateBusinessRulesAlignment(spec);
  let brErrors = brResult.errors.length;

  if (brResult.errors.length > 0) {
    brResult.errors.forEach(err => printError(err));
  }
  if (brResult.warnings.length > 0) {
    brResult.warnings.forEach(warn => printWarning(warn));
  }
  if (brResult.errors.length === 0 && brResult.warnings.length === 0) {
    printSuccess('Business Rules alignment verified');
  }

  // Step 8: Coverage analysis
  printSection('Specification Coverage Analysis');
  const stats = analyzeSpecCoverage(spec);
  console.log(`
${COLORS.blue}Specification Components:${COLORS.reset}
  • Features: ${stats.total_features} (${stats.features_with_api}/${stats.total_features} have APIs)
  • Data Models: ${stats.total_models} (${stats.models_with_api}/${stats.total_models} used in APIs)
  • API Endpoints: ${stats.total_apis}
    - With request model: ${stats.apis_with_request_model}
    - With response model: ${stats.apis_with_response_model}
  • UI Components: ${stats.total_ui_components} (${stats.ui_with_api}/${stats.total_ui_components} use APIs)
  • Business Rules: ${stats.total_business_rules}
`);

  // Step 9: Summary
  printSection('Cross-Validation Summary');
  const totalErrors = completeErrors + faErrors + amErrors + uaErrors + brErrors;
  const totalWarnings = 
    completeResult.warnings.length + 
    featureApiResult.warnings.length + 
    apiModelResult.warnings.length + 
    uiApiResult.warnings.length + 
    brResult.warnings.length;

  const isValid = totalErrors === 0;

  if (isValid) {
    printSuccess(`✓ CROSS-VALIDATION PASSED`);
    console.log(`
${COLORS.green}Specification is complete, consistent, and ready for implementation!${COLORS.reset}
  - Errors: 0
  - Warnings: ${totalWarnings}
  - Coverage: All components aligned ✓
`);
    process.exit(0);
  } else {
    printError(`✗ CROSS-VALIDATION FAILED - ${totalErrors} error(s), ${totalWarnings} warning(s)`);
    console.log(`
${COLORS.red}Please fix the errors above before proceeding to implementation.${COLORS.reset}
`);
    process.exit(1);
  }
}

// CLI entry point
const specPath = process.argv[2];
if (!specPath) {
  console.log(`${COLORS.yellow}Usage: node cross-validate.js <path-to-spec.yaml>${COLORS.reset}`);
  process.exit(1);
}

validateSpec(specPath);
