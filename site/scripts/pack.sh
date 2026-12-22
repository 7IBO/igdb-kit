#!/usr/bin/env bash
# Packs the static export for the claude.ai preview, which serves the files
# under a path of its own and refuses names starting with "_": _next becomes
# next, every root-absolute URL becomes relative, and each page sets a <base>
# to the export's root before anything loads. Build with NEXT_PUBLIC_BASE=.
# The browser's preload scanner still tries a few files beside the page
# before the <base> exists: wasted requests, in the preview only.
set -euo pipefail
src=${1:-out}; dst=${2:-/home/user/igdb-preview}
rm -rf "$dst"; cp -r "$src" "$dst"; cd "$dst"
find . -name "*.txt" -delete
rm -rf _not-found
mv _next next
find next/static -maxdepth 1 -type d -not -name chunks -not -name media -not -name static -exec rm -rf {} +
python3 - <<'PY'
import os, re
for root, _, files in os.walk('.'):
    for f in files:
        p = os.path.join(root, f)[2:]
        if not (f.endswith('.html') or f.endswith('.js')):
            continue
        s = open(p, encoding='utf-8').read().replace('/_next/', '/next/')
        # "/x, \"/x and ="/x are root paths; "//" (another host) is left alone.
        s = re.sub(r'((?:\\)?")/(?=[A-Za-z0-9])', r'\1', s)
        if f.endswith('.html'):
            rel = '' if p == 'index.html' else p
            base = ('<script>(function(){var h=location.href.split("#")[0].split("?")[0],'
                    'p="%s";if(p&&h.slice(-p.length)===p)h=h.slice(0,-p.length);'
                    'else h=h.replace(/[^/]*$/,"");'
                    'var b=document.createElement("base");b.href=h;'
                    'document.head.appendChild(b)})()</script>') % rel
            s = s.replace('<head>', '<head>' + base, 1)
        open(p, 'w', encoding='utf-8').write(s)
PY
