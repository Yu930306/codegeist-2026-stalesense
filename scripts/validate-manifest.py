"""Validate stale-sense/manifest.yml cross-references without Forge login.

Checks every reference the Forge deployer would resolve:
- UI modules -> resources + resolver functions
- rovo:agent -> prompt resource file, actions, skills
- rovo:skill -> source dir + SKILL.md, dependency tools
- rovo:mcp -> tools, name length, single module
- action -> function keys, actionVerb values
- function handlers -> source files exist
- app.id format, app.rovo tag length, manifest size limit
"""
import os
import re
import sys
import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, 'manifest.yml')

errors = []
warnings = []


def err(msg):
    errors.append(msg)


def warn(msg):
    warnings.append(msg)


with open(MANIFEST) as f:
    m = yaml.safe_load(f)

# --- size -----------------------------------------------------------------
size = os.path.getsize(MANIFEST)
print(f'manifest size: {size} bytes (limit 200000)')
if size > 200000:
    err('manifest exceeds 200KB')

modules = m.get('modules', {})
functions = {fn['key']: fn for fn in modules.get('function', [])}
actions = {a['key']: a for a in modules.get('action', [])}
resources = {r['key']: r for r in m.get('resources', [])}
skills = {s['key']: s for s in modules.get('rovo:skill', [])}

# --- function handlers exist ----------------------------------------------
for key, fn in functions.items():
    handler = fn.get('handler', '')
    if '.' not in handler:
        err(f"function {key}: handler '{handler}' has no module.export form")
        continue
    mod, _exp = handler.rsplit('.', 1)
    for cand in (f'src/{mod}.js', f'src/{mod}.jsx'):
        if os.path.exists(os.path.join(ROOT, cand)):
            break
    else:
        err(f"function {key}: handler module src/{mod}.js does not exist")

# --- UI modules ------------------------------------------------------------
for mod_name in ('jira:projectPage', 'jira:issuePanel'):
    for mod in modules.get(mod_name, []):
        res = mod.get('resource')
        if res not in resources:
            err(f"{mod_name} {mod.get('key')}: resource '{res}' not declared")
        else:
            rpath = resources[res]['path']
            if not os.path.exists(os.path.join(ROOT, rpath)):
                err(f"{mod_name} {mod.get('key')}: resource path {rpath} missing")
        resolver_fn = (mod.get('resolver') or {}).get('function')
        if resolver_fn not in functions:
            err(f"{mod_name} {mod.get('key')}: resolver function '{resolver_fn}' missing")
        if mod.get('render') != 'native':
            warn(f"{mod_name} {mod.get('key')}: render is not 'native'")

# --- rovo:agent ------------------------------------------------------------
for agent in modules.get('rovo:agent', []):
    if len(agent.get('name', '')) > 30:
        err(f"rovo:agent {agent['key']}: name exceeds 30 chars")
    prompt = agent.get('prompt', '')
    mm = re.match(r'resource:([^;]+);(.+)', prompt)
    if not mm:
        err(f"rovo:agent {agent['key']}: prompt '{prompt}' is not a resource reference")
    else:
        rkey, rfile = mm.group(1), mm.group(2)
        if rkey not in resources:
            err(f"rovo:agent {agent['key']}: prompt resource '{rkey}' not declared")
        else:
            fpath = os.path.join(ROOT, resources[rkey]['path'], rfile)
            if not os.path.exists(fpath):
                err(f"rovo:agent {agent['key']}: prompt file {fpath} missing")
    for a in agent.get('actions', []):
        if a not in actions:
            err(f"rovo:agent {agent['key']}: action '{a}' not defined")
    for s in agent.get('skills', []):
        if s not in skills:
            err(f"rovo:agent {agent['key']}: skill '{s}' not defined")

# --- rovo:skill ------------------------------------------------------------
for key, skill in skills.items():
    src_dir = (skill.get('source') or {}).get('dir')
    if not src_dir:
        err(f"rovo:skill {key}: no source.dir")
    else:
        skill_md = os.path.join(ROOT, src_dir, 'SKILL.md')
        if not os.path.exists(skill_md):
            err(f"rovo:skill {key}: SKILL.md missing at {skill_md}")
        else:
            with open(skill_md) as f:
                head = f.read(500)
            if not head.startswith('---'):
                err(f"rovo:skill {key}: SKILL.md lacks YAML frontmatter")
    for t in (skill.get('dependencies') or {}).get('tools', []):
        if t not in actions:
            err(f"rovo:skill {key}: dependency tool '{t}' not defined")

# --- rovo:mcp --------------------------------------------------------------
mcps = modules.get('rovo:mcp', [])
if len(mcps) > 1:
    err('more than one rovo:mcp module (max 1)')
for mcp in mcps:
    if len(mcp.get('name', '')) > 30:
        err(f"rovo:mcp {mcp['key']}: name exceeds 30 chars")
    for t in mcp.get('tools', []):
        if t not in actions:
            err(f"rovo:mcp {mcp['key']}: tool '{t}' not defined")

# --- action ----------------------------------------------------------------
for key, a in actions.items():
    if a.get('function') not in functions:
        err(f"action {key}: function '{a.get('function')}' not defined")
    if a.get('actionVerb') not in ('GET', 'CREATE', 'UPDATE', 'DELETE', 'TRIGGER'):
        err(f"action {key}: bad actionVerb '{a.get('actionVerb')}'")
    if not a.get('description'):
        err(f"action {key}: missing description")

# --- app -------------------------------------------------------------------
app = m.get('app', {})
app_id = app.get('id', '')
if not re.match(r'^ari:cloud:ecosystem::app/[0-9a-f-]{36}$', app_id):
    err(f"app.id '{app_id}' is not a valid Forge app id")
rovo = app.get('rovo', {})
if not rovo:
    warn('app.rovo metadata missing (required from 2027-01-05 for rovo:mcp/skill apps)')
elif len(rovo.get('tag', '')) > 8:
    err('app.rovo.tag exceeds 8 chars')
runtime = (app.get('runtime') or {}).get('name', '')
print(f'runtime: {runtime}, app id: {app_id}')

scopes = (m.get('permissions') or {}).get('scopes', [])
print(f'scopes: {scopes}')
print(f'actions: {len(actions)}, functions: {len(functions)}, resources: {len(resources)}')

for w in warnings:
    print('WARN:', w)
for e in errors:
    print('ERROR:', e)
print(f'\n{len(errors)} errors, {len(warnings)} warnings')
sys.exit(1 if errors else 0)
