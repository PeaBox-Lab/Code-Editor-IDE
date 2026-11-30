'use strict';

/* First-party extras are declared through the same manifest contract as
   community plugins. Command IDs stay stable so saved keybindings continue to
   work after the migration. */

const PB = require('../shared');

const DEFINITIONS = [
  {
    id: 'peabox.vim', version: '1.0.0', name: 'Vim Mode',
    description: 'Modal editing helpers built into the editor.',
    permissions: ['commands'], activationEvents: ['onCommand:view.vim'],
    contributions: { commands: [{ id: 'view.vim', label: 'View: Toggle Vim Mode' }] }
  },
  {
    id: 'peabox.notes', version: '1.0.0', name: 'Notes',
    description: 'Local scratchpad panel.',
    permissions: ['commands'], activationEvents: ['onCommand:notes.open'],
    contributions: { commands: [{ id: 'notes.open', label: 'Notes: Open Scratchpad' }] }
  },
  {
    id: 'peabox.deploy', version: '1.0.0', name: 'Deploy',
    description: 'Runs the configured deploy command in a terminal.',
    permissions: ['commands', 'terminal'], activationEvents: ['onCommand:deploy.run'],
    contributions: { commands: [{ id: 'deploy.run', label: 'Deploy: Run Deploy Command' }] }
  },
  {
    id: 'peabox.ssh', version: '1.0.0', name: 'Remote SSH',
    description: 'Opens a terminal session on a remote host.',
    permissions: ['commands', 'terminal'], activationEvents: ['onCommand:remote.ssh'],
    contributions: { commands: [{ id: 'remote.ssh', label: 'Remote: Connect to SSH host' }] }
  },
  {
    id: 'peabox.themes', version: '1.0.0', name: 'Themes',
    description: 'Named built-in UI and editor themes.',
    permissions: ['commands', 'theme'], activationEvents: ['onCommand:view.themePicker'],
    contributions: { commands: [{ id: 'view.themePicker', label: 'View: Choose Theme…' }] }
  }
];

function list() {
  const plugins = [];
  for (const definition of DEFINITIONS) {
    const parsed = PB.parsePluginManifest(JSON.stringify(definition));
    if (parsed.ok) plugins.push(Object.assign(parsed.plugin, { firstParty: true }));
  }
  return { plugins: plugins };
}

module.exports = { list: list, DEFINITIONS: DEFINITIONS };
