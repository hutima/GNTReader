#!/bin/bash
# Full gate; independent parts in parallel. typecheck and build share tsc -b state, so they stay sequential.
cd "$(dirname "$0")/../../.." || exit 1; L=$(mktemp -d); export SWETE_REPO=$PWD GNTREADER_ROOT=$PWD
j(){ n=$1; shift; ( "$@" >$L/$n.log 2>&1; echo $? >$L/$n.rc ) & }
mods=$(cd scripts/generate; ls test_swete*.py)
for m in $mods; do j py-$m python3 -B -m unittest discover -s scripts/generate -p $m; done
j types bash -c 'npm run typecheck && npm run build'
j lint npm run lint
j vitest env NODE_OPTIONS=--no-experimental-webstorage npm test
wait; bad=0
for n in types lint vitest $(printf 'py-%s ' $mods); do [ -f $L/$n.rc ] || { bad=1; echo "DID NOT RUN $n"; }; done
for r in $L/*.rc; do [ "$(cat $r)" = 0 ] || { bad=1; echo "FAIL $r"; grep -v Warning ${r%.rc}.log | tail -40; }; done
grep -h "^Ran" $L/py-*.log | awk '{s+=$2} END{print "python tests:",s}'; grep -hE "Tests  |Test Files" $L/vitest.log; [ $bad = 0 ] && echo ALL GREEN; exit $bad
