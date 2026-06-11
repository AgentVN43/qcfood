#!/usr/bin/env node

/**
 * Database Schema Validator for Software Factory
 * 
 * Usage:
 *   node schema-validator.js <path-to-spec.yaml>
 * 
 * Description:
 *   Validates data models and schemas against MongoDB best practices
 *   Performs semantic validation and provides optimization suggestions
 *   Outputs: PASS/FAIL + detailed report with recommendations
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
  gray: '\x1b[90m',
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
 * Validate data models structure
 */
function validateDataModels(spec) {
  const errors = [];
  const warnings = [];
  const suggestions = [];

  if (!spec.data_models || spec.data_models.length === 0) {
    errors.push('No data models found in specification');
    return { errors, warnings, suggestions };
  }

  const modelNames = new Set();
  const modelIds = new Set();

  spec.data_models.forEach((model, index) => {
    // Check 1: Model ID format
    if (!model.id || !model.id.match(/^DM\d{3}$/)) {
      errors.push(`Model ${index}: ID must be in format DM### (e.g., DM001)`);
    } else if (modelIds.has(model.id)) {
      errors.push(`Model ${model.id}: Duplicate model ID`);
    }
    modelIds.add(model.id);

    // Check 2: Model name format
    if (!model.name || model.name.length === 0) {
      errors.push(`Model ${model.id}: Name is required`);
    } else if (!model.name.match(/^[A-Z][a-zA-Z0-9]*$/)) {
      errors.push(`Model ${model.id}: Name "${model.name}" must be PascalCase (e.g., User, TaskItem)`);
    } else if (modelNames.has(model.name)) {
      errors.push(`Model ${model.id}: Duplicate model name "${model.name}"`);
    }
    modelNames.add(model.name);

    // Check 3: Description
    if (!model.description || model.description.length < 10) {
      warnings.push(`Model ${model.id}: Description is missing or too short (min 10 chars)`);
    }

    // Check 4: Fields validation
    if (!model.fields || model.fields.length === 0) {
      errors.push(`Model ${model.id}: Must have at least 1 field`);
    } else {
      const fieldNames = new Set();

      model.fields.forEach((field, fieldIndex) => {
        // Field name validation
        if (!field.name || field.name.length === 0) {
          errors.push(`Model ${model.id} Field ${fieldIndex}: Name is required`);
        } else if (!field.name.match(/^[a-z_][a-z0-9_]*$/)) {
          errors.push(`Model ${model.id} Field "${field.name}": Must use snake_case (e.g., created_at, user_id)`);
        } else if (fieldNames.has(field.name)) {
          errors.push(`Model ${model.id} Field "${field.name}": Duplicate field name`);
        }
        fieldNames.add(field.name);

        // Field type validation
        const validTypes = [
          'String', 'Number', 'Boolean', 'Date', 'ObjectId', 'Array', 
          'Mixed', 'Decimal128', 'Buffer', 'reference'
        ];
        if (!field.type || !validTypes.includes(field.type)) {
          errors.push(`Model ${model.id} Field "${field.name}": Invalid type "${field.type}". Valid types: ${validTypes.join(', ')}`);
        }

        // Check for reference validation
        if (field.type === 'reference' && !field.reference) {
          errors.push(`Model ${model.id} Field "${field.name}": Reference type requires 'reference' property pointing to DM###`);
        }

        // Check 5: Field validation rules
        if (field.type === 'String' && field.required === undefined) {
          warnings.push(`Model ${model.id} Field "${field.name}": Consider specifying 'required' flag`);
        }

        // Check 6: Unique constraints
        if (field.unique && field.type !== 'String' && field.type !== 'Number') {
          warnings.push(`Model ${model.id} Field "${field.name}": Unique constraints are typically for String/Number fields`);
        }
      });

      // Check 7: ID field
      const hasIdField = model.fields.some(f => f.name === 'id' || f.name === '_id');
      if (!hasIdField) {
        // Auto-add id field suggestion
        suggestions.push(`Model ${model.id}: Consider explicitly defining 'id' field (will be mapped to _id in MongoDB)`);
      }

      // Check 8: Timestamp fields
      const hasCreatedAt = model.fields.some(f => f.name === 'created_at');
      const hasUpdatedAt = model.fields.some(f => f.name === 'updated_at');
      if (!hasCreatedAt || !hasUpdatedAt) {
        warnings.push(`Model ${model.id}: Missing timestamp fields (created_at, updated_at are recommended)`);
      }
    }

    // Check 9: Relationships validation
    if (model.relationships && model.relationships.length > 0) {
      model.relationships.forEach((rel, relIndex) => {
        if (!rel.model) {
          errors.push(`Model ${model.id} Relationship ${relIndex}: 'model' is required`);
        } else if (!rel.model.match(/^DM\d{3}$/)) {
          errors.push(`Model ${model.id} Relationship: Referenced model "${rel.model}" must be in format DM###`);
        }

        const validRelTypes = ['one-to-one', 'one-to-many', 'many-to-many'];
        if (!rel.type || !validRelTypes.includes(rel.type)) {
          errors.push(`Model ${model.id} Relationship: Invalid type "${rel.type}". Valid: ${validRelTypes.join(', ')}`);
        }
      });
    }

    // Check 10: Indexes
    if (!model.indexes || model.indexes.length === 0) {
      suggestions.push(`Model ${model.id}: No indexes defined. Consider indexing frequently queried fields.`);
    } else {
      model.indexes.forEach((idx, idxIndex) => {
        if (!idx.fields || idx.fields.length === 0) {
          warnings.push(`Model ${model.id} Index ${idxIndex}: Should specify fields`);
        }

        // Check for unique indexes
        const hasUniqueIdx = model.indexes.some(i => i.unique === true);
        if (!hasUniqueIdx && model.fields.some(f => f.unique)) {
          suggestions.push(`Model ${model.id}: Add unique index for fields marked as unique`);
        }
      });
    }
  });

  return { errors, warnings, suggestions };
}

/**
 * Validate relationships between models
 */
function validateRelationships(spec) {
  const errors = [];
  const warnings = [];
  const suggestions = [];

  if (!spec.data_models || spec.data_models.length === 0) {
    return { errors, warnings, suggestions };
  }

  const modelIds = new Set(spec.data_models.map(m => m.id));

  // Check 1: All referenced models exist
  spec.data_models.forEach(model => {
    if (model.relationships) {
      model.relationships.forEach(rel => {
        if (!modelIds.has(rel.model)) {
          errors.push(`Model ${model.id}: References non-existent model ${rel.model}`);
        }
      });
    }

    // Check 2: Reference fields point to valid models
    if (model.fields) {
      model.fields.forEach(field => {
        if (field.type === 'reference' && field.reference) {
          if (!modelIds.has(field.reference)) {
            errors.push(`Model ${model.id} Field "${field.name}": References non-existent model ${field.reference}`);
          }
        }
      });
    }
  });

  // Check 3: Circular dependencies detection
  function hasCyclicDependency(startModel, visited = new Set(), path = []) {
    if (visited.has(startModel)) {
      if (path.includes(startModel)) {
        return true;
      }
    }

    visited.add(startModel);
    path.push(startModel);

    const model = spec.data_models.find(m => m.id === startModel);
    if (model && model.relationships) {
      for (const rel of model.relationships) {
        if (hasCyclicDependency(rel.model, visited, [...path])) {
          return true;
        }
      }
    }

    return false;
  }

  spec.data_models.forEach(model => {
    if (hasCyclicDependency(model.id)) {
      warnings.push(`Model ${model.id}: Possible circular dependency detected. Review relationships.`);
    }
  });

  // Check 4: Recommend normalization
  spec.data_models.forEach(model => {
    if (model.relationships && model.relationships.length > 3) {
      suggestions.push(`Model ${model.id}: Has many relationships (${model.relationships.length}). Consider normalizing.`);
    }
  });

  return { errors, warnings, suggestions };
}

/**
 * Validate against API contracts in spec
 */
function validateApiModelMapping(spec) {
  const errors = [];
  const warnings = [];
  const suggestions = [];

  if (!spec.api_contracts || spec.api_contracts.length === 0) {
    return { errors, warnings, suggestions };
  }

  const modelIds = new Set((spec.data_models || []).map(m => m.id));

  spec.api_contracts.forEach(api => {
    // Check 1: Request model exists
    if (api.request_model && !modelIds.has(api.request_model)) {
      warnings.push(`API ${api.id}: Request model ${api.request_model} not found in data_models`);
    }

    // Check 2: Response model exists
    if (api.response_model && !modelIds.has(api.response_model)) {
      warnings.push(`API ${api.id}: Response model ${api.response_model} not found in data_models`);
    }

    // Check 3: Create/Update endpoints should have request model
    if (['POST', 'PUT', 'PATCH'].includes(api.method?.toUpperCase()) && !api.request_model) {
      warnings.push(`API ${api.id}: ${api.method} endpoint should have a request_model`);
    }

    // Check 4: All endpoints should have response model
    if (!api.response_model) {
      suggestions.push(`API ${api.id}: Consider defining response_model for better documentation`);
    }
  });

  return { errors, warnings, suggestions };
}

/**
 * Performance optimization suggestions
 */
function analyzePerformance(spec) {
  const suggestions = [];

  if (!spec.data_models) {
    return suggestions;
  }

  spec.data_models.forEach(model => {
    // Check 1: Number of fields
    if (model.fields && model.fields.length > 20) {
      suggestions.push(`Model ${model.id}: Has many fields (${model.fields.length}). Consider breaking into sub-models.`);
    }

    // Check 2: Array field handling
    if (model.fields && model.fields.some(f => f.type === 'Array')) {
      suggestions.push(`Model ${model.id}: Uses Array fields. Consider denormalizing for better query performance.`);
    }

    // Check 3: Embedding vs referencing
    if (model.relationships) {
      const embeds = model.relationships.filter(r => r.embed === true);
      const refs = model.relationships.filter(r => r.embed !== true);

      if (embeds.length > 2) {
        suggestions.push(`Model ${model.id}: Multiple embedded relationships may increase document size. Review necessity.`);
      }

      if (refs.length > 3) {
        suggestions.push(`Model ${model.id}: Multiple reference relationships require join operations. Use .populate() carefully.`);
      }
    }

    // Check 4: Missing indexes on foreign keys
    if (model.fields) {
      model.fields.forEach(field => {
        if (field.type === 'reference' || field.type === 'ObjectId') {
          const hasIndex = model.indexes?.some(idx => idx.fields?.includes(field.name));
          if (!hasIndex) {
            suggestions.push(`Model ${model.id}: Field "${field.name}" is a reference but has no index. Add index for query performance.`);
          }
        }
      });
    }

    // Check 5: TTL indexes for auto-expiry
    if (model.fields?.some(f => f.name === 'expires_at' || f.name === 'ttl')) {
      const hasTtlIndex = model.indexes?.some(idx => idx.ttl === true);
      if (!hasTtlIndex) {
        suggestions.push(`Model ${model.id}: Has TTL field but no TTL index. Add TTL index for auto-deletion.`);
      }
    }
  });

  return suggestions;
}

/**
 * Main validation function
 */
function validateSchemas(specPath) {
  printSection('Database Schema Validator v1.1');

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

  // Step 3: Validate data models
  printSection('Data Model Validation');
  const dmResult = validateDataModels(spec);
  let dmErrors = dmResult.errors.length;
  let dmWarnings = dmResult.warnings.length;

  if (dmResult.errors.length > 0) {
    dmResult.errors.forEach(err => printError(err));
  }
  if (dmResult.warnings.length > 0) {
    dmResult.warnings.forEach(warn => printWarning(warn));
  }
  if (dmResult.suggestions.length > 0) {
    dmResult.suggestions.forEach(sugg => printInfo(sugg));
  }
  if (dmResult.errors.length === 0 && dmResult.warnings.length === 0) {
    printSuccess('Data model validation passed');
  }

  // Step 4: Validate relationships
  printSection('Relationship Validation');
  const relResult = validateRelationships(spec);
  let relErrors = relResult.errors.length;

  if (relResult.errors.length > 0) {
    relResult.errors.forEach(err => printError(err));
  }
  if (relResult.warnings.length > 0) {
    relResult.warnings.forEach(warn => printWarning(warn));
  }
  if (relResult.suggestions.length > 0) {
    relResult.suggestions.forEach(sugg => printInfo(sugg));
  }
  if (relResult.errors.length === 0 && relResult.warnings.length === 0) {
    printSuccess('Relationship validation passed');
  }

  // Step 5: Validate API model mapping
  printSection('API & Model Mapping');
  const apiResult = validateApiModelMapping(spec);
  let apiErrors = apiResult.errors.length;

  if (apiResult.errors.length > 0) {
    apiResult.errors.forEach(err => printError(err));
  }
  if (apiResult.warnings.length > 0) {
    apiResult.warnings.forEach(warn => printWarning(warn));
  }
  if (apiResult.suggestions.length > 0) {
    apiResult.suggestions.forEach(sugg => printInfo(sugg));
  }
  if (apiResult.errors.length === 0 && apiResult.warnings.length === 0) {
    printSuccess('API & model mapping validation passed');
  }

  // Step 6: Performance analysis
  printSection('Performance Optimization Suggestions');
  const perfSuggestions = analyzePerformance(spec);
  if (perfSuggestions.length > 0) {
    perfSuggestions.forEach(sugg => printInfo(sugg));
  } else {
    printSuccess('No performance issues detected');
  }

  // Step 7: Summary
  printSection('Validation Summary');
  const totalErrors = dmErrors + relErrors + apiErrors;
  const totalWarnings = dmWarnings + relResult.warnings.length + apiResult.warnings.length;
  const isValid = totalErrors === 0;

  if (isValid) {
    printSuccess(`✓ VALIDATION PASSED`);
    console.log(`
${COLORS.green}Schema design is valid and ready for implementation!${COLORS.reset}
  - Data Models: ${spec.data_models?.length || 0}
  - Relationships: ${spec.data_models?.reduce((sum, m) => sum + (m.relationships?.length || 0), 0) || 0}
  - Indexes: ${spec.data_models?.reduce((sum, m) => sum + (m.indexes?.length || 0), 0) || 0}
  - Warnings: ${totalWarnings}
  - Suggestions: ${dmResult.suggestions.length + relResult.suggestions.length + apiResult.suggestions.length + perfSuggestions.length}
`);
    process.exit(0);
  } else {
    printError(`✗ VALIDATION FAILED - ${totalErrors} error(s), ${totalWarnings} warning(s)`);
    console.log(`
${COLORS.red}Please fix the errors above before proceeding.${COLORS.reset}
`);
    process.exit(1);
  }
}

// CLI entry point
const specPath = process.argv[2];
if (!specPath) {
  console.log(`${COLORS.yellow}Usage: node schema-validator.js <path-to-spec.yaml>${COLORS.reset}`);
  process.exit(1);
}

validateSchemas(specPath);
