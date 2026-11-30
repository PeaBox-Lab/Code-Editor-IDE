'use strict';

/* Per-kit landing snippets and SEO metadata. The source of truth is the same
   reviewed first-party manifests used by the catalog, so a kit rename or new
   contribution is reflected without a network request or CMS. */

const firstPartyKits = require('./first-party-kits');
const kitCatalog = require('./kit-catalog');

const LANDING_VERSION = 1;

const COPY = {
  'peabox.web': {
    slug: 'portable-web-javascript-ide',
    audience: 'web developers',
    focus: 'TypeScript, formatting, tests and React/Vue snippets',
    keywords: ['portable web IDE', 'portable JavaScript IDE', 'offline TypeScript editor', 'USB code editor']
  },
  'peabox.python': {
    slug: 'portable-python-data-ide',
    audience: 'Python and data developers',
    focus: 'pytest, data snippets and format-on-save defaults',
    keywords: ['portable Python IDE', 'offline Python editor', 'portable data IDE', 'USB Python editor']
  },
  'peabox.go': {
    slug: 'portable-go-cloud-ide',
    audience: 'Go and cloud engineers',
    focus: 'gofmt, go test, YAML manifests and container tasks',
    keywords: ['portable Go IDE', 'offline Go editor', 'portable cloud IDE', 'USB Go editor']
  },
  'peabox.rust': {
    slug: 'portable-rust-systems-ide',
    audience: 'Rust systems developers',
    focus: 'rustfmt, clippy, cargo tasks and Rust test snippets',
    keywords: ['portable Rust IDE', 'offline Rust editor', 'portable systems IDE', 'USB Rust editor']
  },
  'peabox.java': {
    slug: 'portable-java-enterprise-ide',
    audience: 'Java enterprise teams',
    focus: 'Maven, Spring snippets and XML-aware formatting',
    keywords: ['portable Java IDE', 'offline Java editor', 'portable enterprise IDE', 'USB Java editor']
  },
  'peabox.php': {
    slug: 'portable-php-web-ide',
    audience: 'PHP web developers',
    focus: 'Pint, Composer, Laravel routes and Blade snippets',
    keywords: ['portable PHP IDE', 'offline PHP editor', 'portable Laravel IDE', 'USB PHP editor']
  },
  'peabox.mobile': {
    slug: 'portable-flutter-react-native-ide',
    audience: 'mobile developers',
    focus: 'Flutter, Dart, React Native and simulator tasks',
    keywords: ['portable Flutter IDE', 'portable React Native IDE', 'offline mobile IDE', 'USB Dart editor']
  },
  'peabox.devops': {
    slug: 'portable-devops-sre-ide',
    audience: 'DevOps and SRE engineers',
    focus: 'Terraform, YAML, shell, SSH and CI task templates',
    keywords: ['portable DevOps IDE', 'offline SRE editor', 'portable Terraform IDE', 'USB YAML editor']
  },
  'peabox.education': {
    slug: 'portable-student-teacher-ide',
    audience: 'students and teachers',
    focus: 'auto-save, word wrap, notes and classroom-friendly defaults',
    keywords: ['portable student IDE', 'portable teacher IDE', 'offline classroom editor', 'USB coding editor']
  }
};

function list() {
  const kits = firstPartyKits.list().kits;
  const catalog = kitCatalog.list().catalog.kits;
  const byId = new Map(catalog.map((entry) => [entry.id, entry]));
  const entries = kits.map((kit) => {
    const copy = COPY[kit.id] || {};
    const pin = byId.get(kit.id) || {};
    const title = 'Portable ' + kit.name + ' IDE';
    return {
      id: kit.id,
      slug: copy.slug || kit.id.replace(/^peabox\./, '').replace(/[^a-z0-9]+/gi, '-') + '-ide',
      title: title,
      seoTitle: title + ' on a USB Stick | PeaBox',
      metaDescription: 'PeaBox is a ' + title.toLowerCase() +
        ' that runs offline from a USB stick, with no account and no cloud. ' + kit.description,
      snippet: 'For ' + (copy.audience || 'developers') + ': ' + (copy.focus || kit.description) +
        '. PeaBox keeps the editor, Git, search, terminal and the ' + kit.name +
        ' kit on one portable, offline drive.',
      keywords: (copy.keywords || []).concat(['PeaBox', 'no account IDE', 'local-first editor']),
      kit: {
        id: kit.id,
        name: kit.name,
        version: kit.version,
        description: kit.description,
        author: kit.author
      },
      reviewed: pin.reviewed === true,
      sha256: pin.sha256 || '',
      contents: {
        settingsKeys: Object.keys(kit.settings || {}).sort(),
        pluginRefs: (kit.plugins || []).slice(),
        snippets: (kit.snippets || []).map((item) => item.prefix),
        tasks: (kit.tasks || []).map((item) => item.id)
      }
    };
  });
  return { landing: { version: LANDING_VERSION, entries: entries } };
}

module.exports = {
  list: list,
  LANDING_VERSION: LANDING_VERSION,
  COPY: COPY
};
