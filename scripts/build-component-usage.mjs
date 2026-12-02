/**
 * Publishes real gallery bindings and state as readable source excerpts.
 * Build after build-component-api.mjs to use the current Angular API in
 * binding examples for components without an Angular preview case.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ImplicitReceiver, RecursiveAstVisitor, TmplAstRecursiveVisitor, TmplAstSwitchBlock, parseTemplate,
} from '@angular/compiler';
import ts from 'typescript';
import { EMR_CATALOG } from '../packages/emr-ui/catalog.manifest.ts';
import { EMR_COMPONENT_API } from '../packages/emr-react/harness/gallery/component-api-manifest.ts';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const gallery = join(root, 'packages/emr-react/harness/gallery');
const parity = join(gallery, 'parity');
const angularFile = join(root, 'examples/angular-preview/preview-app.component.ts');

const fixtureFiles = readdirSync(parity)
  .filter((file) => /^entries-.*\.tsx$/.test(file))
  .map((file) => join(parity, file));
// A relative import marked `// usage: include` shares a fixture module with the excerpt, so a
// reader sees the data shape (for example a menu item tree) instead of an opaque helper call.
const INCLUDE_MARKER = /usage:\s*include/;
function includedFixtureModules(file) {
  const modules = [];
  for (const match of readFileSync(file, 'utf8').matchAll(/from\s+'(\.[^']+)';[^\n]*\/\/\s*usage:\s*include/g)) {
    const resolved = ['.ts', '.tsx'].map((extension) => join(dirname(file), match[1] + extension)).find(existsSync);
    if (!resolved) throw new Error(`Cannot resolve usage-included module ${match[1]} from ${file}`);
    modules.push(resolved);
  }
  return modules;
}
const includedModules = [...new Set([...fixtureFiles, angularFile].flatMap(includedFixtureModules))];

// Bind the fixture files themselves. Imported packages are deliberately left
// outside the excerpt instead of traversing a renderer's implementation.
const program = ts.createProgram([...fixtureFiles, angularFile, ...includedModules], {
  target: ts.ScriptTarget.Latest,
  jsx: ts.JsxEmit.Preserve,
  noLib: true,
  noResolve: true,
});
const checker = program.getTypeChecker();
const SUPPORT_LIMIT = 12_000;

function readSource(path) {
  const source = program.getSourceFile(path);
  if (!source) throw new Error(`Could not read usage fixture source ${path}`);
  return source;
}

function property(object, key) {
  return object?.properties
    .find((member) => ts.isPropertyAssignment(member) && member.name.getText() === key)
    ?.initializer;
}

function storeSnippet(snippets, selector, snippet) {
  if (snippets.has(selector)) throw new Error(`Duplicate usage fixture for ${selector}`);
  snippets.set(selector, snippet);
}

function dedent(text) {
  const lines = text.trimEnd().replace(/^\s*\n/, '').split('\n');
  const nonBlank = lines.filter((line) => line.trim());
  const indentation = Math.min(...nonBlank.map((line) => line.match(/^\s*/)[0].length));
  return lines.map((line) => line.slice(indentation)).join('\n');
}

function sourceExcerpt(node) {
  const source = node.getSourceFile();
  const start = source.getLineAndCharacterOfPosition(node.getStart());
  const [first, ...body] = node.getText().split('\n');
  const indent = new RegExp(`^ {0,${start.character}}`);
  return [first, ...body.map((line) => line.replace(indent, ''))].join('\n');
}

/** The top-level declaration an import marked `// usage: include` refers to, or undefined. */
function includedImportDeclaration(declaration) {
  if (!ts.isImportSpecifier(declaration)) return undefined;
  const importDeclaration = declaration.parent?.parent?.parent;
  if (!importDeclaration || !ts.isImportDeclaration(importDeclaration)) return undefined;
  const source = importDeclaration.getSourceFile();
  const trailing = ts.getTrailingCommentRanges(source.text, importDeclaration.getEnd()) ?? [];
  if (!trailing.some((range) => INCLUDE_MARKER.test(source.text.slice(range.pos, range.end)))) return undefined;
  const specifier = importDeclaration.moduleSpecifier.text;
  const target = ['.ts', '.tsx'].map((extension) => program.getSourceFile(join(dirname(source.fileName), specifier + extension))).find(Boolean);
  const name = (declaration.propertyName ?? declaration.name).text;
  return target?.statements.find((statement) => (
    ts.isVariableStatement(statement)
      ? statement.declarationList.declarations.some((item) => item.name.getText() === name)
      : statement.name?.getText() === name
  ));
}

function supportDeclaration(declaration, source, host) {
  const included = includedImportDeclaration(declaration);
  if (included) return included;
  if (host && declaration.parent === host && declaration.name) return declaration;
  if (ts.isVariableDeclaration(declaration) && ts.isVariableStatement(declaration.parent?.parent)) {
    const statement = declaration.parent.parent;
    if (statement.parent === source) return statement;
  }
  if (declaration.parent === source && (
    ts.isFunctionDeclaration(declaration) || ts.isClassDeclaration(declaration)
    || ts.isTypeAliasDeclaration(declaration) || ts.isInterfaceDeclaration(declaration)
    || ts.isEnumDeclaration(declaration)
  )) return declaration;
  return undefined;
}

function supportFor(source, roots, explicit = [], host) {
  const pending = [];
  const seen = new Set();
  const included = [];
  const omitted = [];
  let length = 0;

  function enqueue(node) {
    if (seen.has(node)) return;
    seen.add(node);
    pending.push(node);
  }

  function follow(node) {
    if (ts.isIdentifier(node)) {
      const symbol = ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
      for (const declaration of symbol?.declarations ?? []) {
        const support = supportDeclaration(declaration, source, host);
        if (support) enqueue(support);
      }
    }
    ts.forEachChild(node, follow);
  }

  explicit.forEach(enqueue);
  roots.forEach(follow);
  // Direct bindings get space before their transitive helper dependencies.
  for (const node of pending) {
    const excerpt = sourceExcerpt(node);
    if (length + excerpt.length > SUPPORT_LIMIT) {
      const name = ts.isVariableStatement(node)
        ? node.declarationList.declarations.map((item) => item.name.getText()).join(', ')
        : node.name?.getText();
      if (name) omitted.push(name);
      continue;
    }
    length += excerpt.length + 2;
    included.push({ node, excerpt });
    follow(node);
  }

  // Shared fixture modules first, then this file's declarations in source order.
  included.sort((a, b) => (a.node.getSourceFile() === source) - (b.node.getSourceFile() === source)
    || a.node.getStart() - b.node.getStart());
  const external = omitted.length ? `// Further gallery declarations: ${omitted.join(', ')}\n\n` : '';
  const variables = included.filter(({ node }) => !host || node.parent !== host).map(({ excerpt }) => excerpt);
  const members = host && included.filter(({ node }) => node.parent === host).map(({ excerpt }) => excerpt);
  if (members?.length) {
    const body = members.join('\n\n').split('\n').map((line) => line ? `  ${line}` : '').join('\n');
    variables.push(`class PreviewHostExcerpt {\n${body}\n}`);
  }
  return external + variables.join('\n\n');
}

function fixtureDeclaration(member, component) {
  const declaration = property(component, member);
  if (!declaration) throw new Error(`Missing ${member} in ${property(component, 'selector')?.getText()}`);
  // Match the indentation of the owning object property, not the function body.
  const source = declaration.getSourceFile();
  const line = source.getLineAndCharacterOfPosition(declaration.parent.getStart()).line;
  const indentation = declaration.parent.getStart() - source.getPositionOfLineAndCharacter(line, 0);
  const [signature, ...body] = declaration.getText().split('\n');
  return `const ${member} = ${[signature, ...body.map((line) => line.replace(new RegExp(`^ {0,${indentation}}`), ''))].join('\n')};`;
}

function mappedFixtures(call) {
  // Four clinical lists use a shared renderer and a literal table of seeds.
  const mapper = call.parent;
  const mapCall = mapper.parent;
  if (!ts.isArrowFunction(mapper) || !ts.isCallExpression(mapCall)
    || !ts.isPropertyAccessExpression(mapCall.expression) || mapCall.expression.name.text !== 'map') {
    return [];
  }
  let rows = mapCall.expression.expression;
  while (ts.isParenthesizedExpression(rows) || ts.isAsExpression(rows)) rows = rows.expression;
  if (!ts.isArrayLiteralExpression(rows)) return [];
  const parameter = mapper.parameters[0].name.getText();
  return rows.elements.map((row) => {
    const selector = property(row, 'selector');
    if (!selector || !ts.isStringLiteral(selector)) throw new Error('Mapped fixture requires a literal selector');
    // Use the exact seed object paired with the gallery's own bindings.
    const seed = ts.createPrinter().printNode(ts.EmitHint.Expression, row, row.getSourceFile());
    return { selector: selector.text, setup: `const ${parameter} = ${seed};\n\n`, seedNode: row };
  });
}

function collectGalleryFixtures() {
  const snippets = new Map();
  for (const file of fixtureFiles) {
    const source = readSource(file);
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
        && node.expression.text === 'defineParityEntry') {
        const [component] = node.arguments;
        const selector = property(component, 'selector');
        const fixtures = selector && ts.isStringLiteral(selector)
          ? [{ selector: selector.text, setup: '' }]
          : mappedFixtures(node);
        if (!fixtures.length) throw new Error(`Usage extraction could not resolve a selector in ${file}`);
        const state = fixtureDeclaration('createInitialState', component);
        for (const { selector: tag, setup, seedNode } of fixtures) {
          const excerpt = (member) => {
            const roots = [seedNode, property(component, 'createInitialState'), property(component, member)].filter(Boolean);
            const support = supportFor(source, roots);
            return `${support ? support + '\n\n' : ''}${setup}${state}\n\n${fixtureDeclaration(member, component)}`;
          };
          storeSnippet(snippets, tag, { react: excerpt('renderReact'), lit: excerpt('renderLit') });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return snippets;
}

function angularHostRoots(group, host) {
  const names = new Set();
  class ReadNames extends RecursiveAstVisitor {
    visitPropertyRead(node, context) {
      if (node.receiver instanceof ImplicitReceiver) names.add(node.name);
      super.visitPropertyRead(node, context);
    }
  }
  const read = new ReadNames();
  class ReadBindings extends TmplAstRecursiveVisitor {
    visitBoundAttribute(node) { read.visit(node.value.ast); }
    visitBoundEvent(node) { read.visit(node.handler.ast); }
    visitBoundText(node) { read.visit(node.value.ast); }
    visitLetDeclaration(node) { read.visit(node.value.ast); }
    visitIfBlockBranch(node) {
      if (node.expression) read.visit(node.expression.ast);
      super.visitIfBlockBranch(node);
    }
    visitForLoopBlock(node) {
      read.visit(node.expression.ast);
      read.visit(node.trackBy.ast);
      super.visitForLoopBlock(node);
    }
    visitSwitchBlock(node) {
      read.visit(node.expression.ast);
      super.visitSwitchBlock(node);
    }
    visitSwitchBlockCase(node) {
      if (node.expression) read.visit(node.expression.ast);
    }
  }
  const visitor = new ReadBindings();
  group.children.forEach((node) => node.visit(visitor));
  return host.members.filter((node) => node.name && names.has(node.name.getText()));
}

function collectAngularFixtures() {
  const source = readSource(angularFile);
  const preview = source.statements.find((node) =>
    ts.isClassDeclaration(node) && node.name?.text === 'PreviewAppComponent');
  const decorator = preview && ts.getDecorators(preview)?.find((node) =>
    ts.isCallExpression(node.expression) && node.expression.expression.getText() === 'Component');
  const template = property(decorator?.expression.arguments[0], 'template');
  if (!template || !ts.isNoSubstitutionTemplateLiteral(template)) {
    throw new Error('Could not find the Angular preview template');
  }

  const parsed = parseTemplate(template.text, angularFile);
  if (parsed.errors?.length) throw new Error(parsed.errors.map(String).join('\n'));
  const fixtureSwitch = parsed.nodes.find((node) =>
    node instanceof TmplAstSwitchBlock && node.expression.source === 'selector()');
  if (!fixtureSwitch) throw new Error('Could not find the Angular preview selector switch');

  const snippets = new Map();
  for (const group of fixtureSwitch.groups) {
    const excerpt = dedent(template.text.slice(group.startSourceSpan.end.offset, group.endSourceSpan.start.offset));
    const support = supportFor(source, [], angularHostRoots(group, preview), preview);
    for (const branch of group.cases) {
      const selector = branch.expression?.ast?.value;
      if (typeof selector === 'string') storeSnippet(snippets, selector, { excerpt, support });
    }
  }
  return snippets;
}

function angularBinding(selector) {
  const api = EMR_COMPONENT_API[selector];
  if (!api) throw new Error(`Missing Angular API for ${selector}`);
  // Required inputs form the minimum contract. Include familiar controlled
  // bindings when the component exposes them as optional inputs.
  const stateKeys = ['model', 'definition', 'options', 'value', 'items'];
  const inputs = api.inputs.filter(({ name, required }) => required || stateKeys.includes(name));
  const event = api.outputs.find(({ name }) => name === 'intent')
    ?? api.outputs.find(({ name }) => name === 'valueChange')
    ?? api.outputs[0];
  const bindings = inputs.map(({ name }) => `[${name}]="${name}"`);
  if (event) {
    const payload = event.type === 'void' ? '' : '$event';
    const handler = event.name[0].toUpperCase() + event.name.slice(1);
    bindings.push(`(${event.name})="on${handler}(${payload})"`);
  }
  return bindings.length ? `<${selector}\n  ${bindings.join('\n  ')}\n/>` : `<${selector}></${selector}>`;
}

function catalogSelector(entry) {
  if (entry.id === 'EmrClinicalCellRendererDirective') return 'emr-clinical-cell-renderer';
  if (!entry.selector) throw new Error(`No gallery selector for ${entry.id}`);
  return entry.selector;
}

const selectors = new Set(EMR_CATALOG.map(catalogSelector));
const galleryFixtures = collectGalleryFixtures();
const angularFixtures = collectAngularFixtures();
const missing = [...selectors].filter((selector) => !galleryFixtures.has(selector));
const orphaned = [...new Set([...galleryFixtures.keys(), ...angularFixtures.keys()])]
  .filter((selector) => !selectors.has(selector));
if (missing.length || orphaned.length) {
  throw new Error(`Usage coverage mismatch. Missing: ${missing.join(', ')}. Orphaned: ${orphaned.join(', ')}.`);
}

const snippets = Object.fromEntries([...selectors].sort().map((selector) => {
  const angular = angularFixtures.get(selector);
  return [selector, {
    ...galleryFixtures.get(selector),
    angular: angular?.excerpt ?? angularBinding(selector),
    angularKind: angular === undefined ? 'binding' : 'preview',
    ...(angular?.support ? { angularSupport: angular.support } : {}),
  }];
}));
const out = join(root, 'packages/emr-react/harness/next/public/component-usage.json');
writeFileSync(out, JSON.stringify(snippets) + '\n', 'utf8');
console.log(`Generated usage excerpts for ${selectors.size} components (${angularFixtures.size} Angular previews)`);
