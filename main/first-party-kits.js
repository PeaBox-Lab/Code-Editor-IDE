'use strict';

/* First-party role kits use the same manifest contract as workspace kits.
   They declare settings patches, plugin references, snippets and task templates;
   the built-in commands and workers continue to execute their behavior. */

const PB = require('../shared');

function kit(id, name, description, settings, plugins, snippets, tasks) {
  return {
    id: id, schema: 1, version: '1.0.0', name: name, description: description,
    author: 'PeaBox', settings: settings, plugins: plugins,
    snippets: snippets, tasks: tasks
  };
}

const DEFINITIONS = [
  kit('peabox.web', 'Web / JS', 'TypeScript, formatting, tests and web snippets.',
    { tabSize: 2, formatOnSave: true, formatOnSaveLanguages: 'javascript,typescript,json,html,css,scss,less,markdown' },
    ['peabox.themes'],
    [{ language: 'typescript', prefix: 'reactfc', body: 'export function ${1:Name}() {\n  return <div>$0</div>;\n}' }],
    [{ id: 'web.test', label: 'Web: Run Tests', command: 'npm test' }]),
  kit('peabox.python', 'Python / Data', 'Python formatting, pytest tasks and data snippets.',
    { tabSize: 4, formatOnSave: true, formatOnSaveLanguages: 'python,json,markdown' },
    [],
    [{ language: 'python', prefix: 'pytest', body: 'def test_${1:name}():\n    assert ${2:value}$0' }],
    [{ id: 'python.test', label: 'Python: Run pytest', command: 'python -m pytest' }]),
  kit('peabox.go', 'Go / Cloud', 'Go formatting, tests and container task templates.',
    { tabSize: 4, formatOnSave: true, formatOnSaveLanguages: 'go,json,yaml,markdown' },
    [],
    [{ language: 'go', prefix: 'gotest', body: 'func Test${1:Name}(t *testing.T) {\n    $0\n}' }],
    [{ id: 'go.test', label: 'Go: Run Tests', command: 'go test ./...' }]),
  kit('peabox.rust', 'Rust / Systems', 'rustfmt, clippy, cargo tasks and Rust snippets.',
    { tabSize: 4, formatOnSave: true, formatOnSaveLanguages: 'rust,toml,markdown' },
    [],
    [{ language: 'rust', prefix: 'rstest', body: '#[test]\nfn ${1:name}() {\n    $0\n}' }],
    [{ id: 'rust.test', label: 'Rust: Cargo Test', command: 'cargo test' }]),
  kit('peabox.java', 'Java / Enterprise', 'Java formatting, Maven tasks and Spring snippets.',
    { tabSize: 4, formatOnSave: true, formatOnSaveLanguages: 'java,json,xml,markdown' },
    [],
    [{ language: 'java', prefix: 'springget', body: '@GetMapping("/${1:path}")\npublic ${2:String} ${3:method}() {\n    return $0;\n}' }],
    [{ id: 'java.test', label: 'Java: Maven Test', command: 'mvn test' }]),
  kit('peabox.php', 'PHP / Web', 'Pint formatting, Composer tasks and Laravel snippets.',
    { tabSize: 4, formatOnSave: true, formatOnSaveLanguages: 'php,json,blade,markdown' },
    [],
    [{ language: 'php', prefix: 'phproute', body: 'Route::get("/${1:path}", function () {\n    return $0;\n});' }],
    [{ id: 'php.test', label: 'PHP: Composer Test', command: 'composer test' }]),
  kit('peabox.mobile', 'Mobile', 'Flutter, React Native and simulator task templates.',
    { tabSize: 2, formatOnSave: true, formatOnSaveLanguages: 'dart,javascript,typescript,json,markdown' },
    [],
    [{ language: 'dart', prefix: 'widget', body: 'class ${1:Name} extends StatelessWidget {\n  const ${1:Name}({super.key});\n\n  @override\n  Widget build(BuildContext context) => $0;\n}' }],
    [{ id: 'mobile.test', label: 'Mobile: Flutter Test', command: 'flutter test' }]),
  kit('peabox.devops', 'DevOps / SRE', 'Shell, YAML, Terraform and SSH-focused workflows.',
    { tabSize: 2, wordWrap: true, formatOnSave: true, formatOnSaveLanguages: 'shell,yaml,toml,json,markdown' },
    ['peabox.ssh'],
    [{ language: 'yaml', prefix: 'ghaction', body: 'name: ${1:CI}\non:\n  push:\n    branches: [${2:main}]\njobs:\n  ${3:build}:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: $0' }],
    [{ id: 'devops.validate', label: 'DevOps: Validate Terraform', command: 'terraform validate' }]),
  kit('peabox.education', 'Student / Teacher', 'Auto-save, word wrap and classroom-friendly defaults.',
    { autoSave: true, autoSaveDelay: 1000, wordWrap: true, fontSize: 15, minimap: false },
    ['peabox.notes', 'peabox.themes'],
    [{ language: 'markdown', prefix: 'assignment', body: '## ${1:Assignment}\n\n- [ ] ${2:Task}\n- [ ] $0' }],
    [{ id: 'education.preview', label: 'Education: Preview Notes', command: 'npm run dev' }])
];

function list() {
  const kits = [];
  for (const definition of DEFINITIONS) {
    const parsed = PB.parseKitManifest(JSON.stringify(definition));
    if (parsed.ok) kits.push(Object.assign(parsed.kit, { firstParty: true }));
  }
  return { kits: kits };
}

module.exports = { list: list, DEFINITIONS: DEFINITIONS };
