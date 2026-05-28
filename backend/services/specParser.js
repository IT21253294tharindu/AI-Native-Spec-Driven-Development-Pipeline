const yaml = require('js-yaml');
const { marked } = require('marked');

//Spec Parser Service
//Parses feature specifications from Markdown, YAML, or JSON formats into a unified internal schema.

class SpecParser {

  //Detect the format of a spec from its content or file extension
  static detectFormat(content, filename = '') {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'yaml' || ext === 'yml') return 'yaml';
    if (ext === 'json') return 'json';
    if (ext === 'md' || ext === 'markdown') return 'markdown';

    // Try to auto-detect from content
    try {
      JSON.parse(content);
      return 'json';
    } catch { }

    try {
      const parsed = yaml.load(content);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return 'yaml';
      }
    } catch { }

    return 'markdown';
  }

  // Parse spec content based on its format
  static parse(content, format) {
    switch (format) {
      case 'yaml':
        return this.parseYAML(content);
      case 'json':
        return this.parseJSON(content);
      case 'markdown':
        return this.parseMarkdown(content);
      default:
        throw new Error(`Unsupported format: ${format}`);
    }
  }

  // Parse YAML specification
  static parseYAML(content) {
    const data = yaml.load(content);
    return this.normalize(data);
  }

  //Parse JSON specification
  static parseJSON(content) {
    const data = JSON.parse(content);
    return this.normalize(data);
  }

  // Parse Markdown specification by extracting sections from headings
  static parseMarkdown(content) {
    const sections = {};
    let currentSection = null;
    let currentContent = [];

    const lines = content.split('\n');

    for (const line of lines) {
      const headingMatch = line.match(/^#{1,3}\s+(.+)/);
      if (headingMatch) {
        if (currentSection) {
          sections[currentSection] = currentContent.join('\n').trim();
        }
        currentSection = this.normalizeSectionName(headingMatch[1].trim());
        currentContent = [];
      } else {
        currentContent.push(line);
      }
    }

    if (currentSection) {
      sections[currentSection] = currentContent.join('\n').trim();
    }

    return this.normalize(sections);
  }

  // Normalize section names to match our internal schema keys
  static normalizeSectionName(name) {
    const mapping = {
      'title': 'title',
      'feature': 'title',
      'feature title': 'title',
      'name': 'title',
      'objective': 'objective',
      'feature objective': 'objective',
      'goal': 'objective',
      'description': 'objective',
      'user story': 'userStory',
      'user stories': 'userStory',
      'story': 'userStory',
      'business rules': 'businessRules',
      'business logic': 'businessRules',
      'rules': 'businessRules',
      'acceptance criteria': 'acceptanceCriteria',
      'acceptance': 'acceptanceCriteria',
      'criteria': 'acceptanceCriteria',
      'ac': 'acceptanceCriteria',
      'non-functional requirements': 'nonFunctionalRequirements',
      'non functional requirements': 'nonFunctionalRequirements',
      'nfr': 'nonFunctionalRequirements',
      'nfrs': 'nonFunctionalRequirements',
      'performance': 'nonFunctionalRequirements',
      'out of scope': 'outOfScope',
      'out-of-scope': 'outOfScope',
      'exclusions': 'outOfScope',
      'not in scope': 'outOfScope'
    };

    const lower = name.toLowerCase().replace(/[^a-z\s-]/g, '').trim();
    return mapping[lower] || lower;
  }

  //Normalize parsed data into our unified schema
  static normalize(data) {
    return {
      title: this.extractString(data, ['title', 'feature', 'name', 'feature_title', 'featureTitle']) || 'Untitled Feature',
      objective: this.extractString(data, ['objective', 'goal', 'description', 'feature_objective', 'featureObjective']) || '',
      userStory: this.extractString(data, ['userStory', 'user_story', 'story', 'user_stories']) || '',
      businessRules: this.extractList(data, ['businessRules', 'business_rules', 'rules', 'business_logic']),
      acceptanceCriteria: this.extractList(data, ['acceptanceCriteria', 'acceptance_criteria', 'criteria', 'ac']),
      nonFunctionalRequirements: this.extractList(data, ['nonFunctionalRequirements', 'non_functional_requirements', 'nfr', 'nfrs']),
      outOfScope: this.extractList(data, ['outOfScope', 'out_of_scope', 'exclusions', 'not_in_scope'])
    };
  }

  //Extract a string value from data trying multiple possible keys
  static extractString(data, keys) {
    for (const key of keys) {
      if (data[key] && typeof data[key] === 'string') {
        return data[key].trim();
      }
    }
    return '';
  }

  // Extract a list value from data trying multiple possible keys
  static extractList(data, keys) {
    for (const key of keys) {
      const value = data[key];
      if (Array.isArray(value)) {
        return value.map(item => String(item).trim());
      }
      if (typeof value === 'string') {
        // Parse bullet points or numbered lists from string
        return value
          .split('\n')
          .map(line => line.replace(/^[-*•]\s*/, '').replace(/^\d+\.\s*/, '').trim())
          .filter(line => line.length > 0);
      }
    }
    return [];
  }
}

module.exports = SpecParser;
