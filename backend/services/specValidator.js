//Spec Validator Service
//Validates that parsed specifications contain all required sections before pipeline execution begins.

class SpecValidator {
  static REQUIRED_FIELDS = [
    { key: 'objective', label: 'Feature Objective' },
    { key: 'userStory', label: 'User Story' },
    { key: 'businessRules', label: 'Business Rules', isList: true },
    { key: 'acceptanceCriteria', label: 'Acceptance Criteria', isList: true }
  ];

  static OPTIONAL_FIELDS = [
    { key: 'nonFunctionalRequirements', label: 'Non-Functional Requirements', isList: true },
    { key: 'outOfScope', label: 'Out of Scope', isList: true }
  ];

  //Validate a parsed spec, returning errors and warnings
  static validate(parsedData) {
    const errors = [];
    const warnings = [];

    // Check title
    if (!parsedData.title || parsedData.title === 'Untitled Feature') {
      errors.push('Missing or empty: Feature Title');
    }

    // Check required fields
    for (const field of this.REQUIRED_FIELDS) {
      if (field.isList) {
        if (!parsedData[field.key] || !Array.isArray(parsedData[field.key]) || parsedData[field.key].length === 0) {
          errors.push(`Missing or empty: ${field.label}`);
        }
      } else {
        if (!parsedData[field.key] || parsedData[field.key].trim().length === 0) {
          errors.push(`Missing or empty: ${field.label}`);
        }
      }
    }

    // Check optional fields (warnings only)
    for (const field of this.OPTIONAL_FIELDS) {
      if (field.isList) {
        if (!parsedData[field.key] || !Array.isArray(parsedData[field.key]) || parsedData[field.key].length === 0) {
          warnings.push(`Optional section missing: ${field.label}`);
        }
      } else {
        if (!parsedData[field.key] || parsedData[field.key].trim().length === 0) {
          warnings.push(`Optional section missing: ${field.label}`);
        }
      }
    }

    // Quality checks
    if (parsedData.acceptanceCriteria && parsedData.acceptanceCriteria.length < 2) {
      warnings.push('Consider adding more acceptance criteria for better test coverage');
    }

    if (parsedData.objective && parsedData.objective.length < 20) {
      warnings.push('Feature objective is very short — consider adding more detail');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      summary: {
        title: parsedData.title,
        sectionsFound: Object.keys(parsedData).filter(
          k => parsedData[k] && (typeof parsedData[k] === 'string' ? parsedData[k].trim().length > 0 : parsedData[k].length > 0)
        ),
        acceptanceCriteriaCount: parsedData.acceptanceCriteria?.length || 0,
        businessRulesCount: parsedData.businessRules?.length || 0
      }
    };
  }
}

module.exports = SpecValidator;
