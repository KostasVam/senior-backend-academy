# Exp 4: commit-before-processing vs processing-before-commit, with a crash (Runtime.halt) in between.
# max.poll.records=1, one partition holding m1, m2.
. /tmp/common.sh
mk deliv-a 1 2>/dev/null; mk deliv-b 1 2>/dev/null
echo "##### commit first (at most once): crash after commitSync, before APPLY"
prod deliv-a 0 1 2
W topic=deliv-a group=g-first client=w1 mode=commitFirst max=1 2>&1 | grep -v "^$"
echo "-- restart (normal mode: apply, then commit)"
W topic=deliv-a group=g-first client=w2 mode=normal max=1 > /tmp/d1.out 2>&1 & sleep 9; pkill -f Worker; cat /tmp/d1.out
echo; echo "##### process first (at least once): crash after APPLY, before commit"
prod deliv-b 0 1 2
W topic=deliv-b group=g-then client=w1 mode=processFirst max=1 2>&1 | grep -v "^$"
echo "-- restart"
W topic=deliv-b group=g-then client=w2 mode=normal max=1 > /tmp/d2.out 2>&1 & sleep 9; pkill -f Worker; cat /tmp/d2.out
echo "-- committed offsets / lag at the end"; lag g-first; lag g-then
echo; echo "##### process first + idempotent consumer (applied ids kept in /tmp/applied.txt, standing for a DB table)"
mk deliv-c 1 2>/dev/null; rm -f /tmp/applied.txt
prod deliv-c 0 1 2
W topic=deliv-c group=g-idem client=w1 mode=processFirst max=1 idem=/tmp/applied.txt 2>&1 | grep -v "^$"
echo "-- restart"
W topic=deliv-c group=g-idem client=w2 mode=normal max=1 idem=/tmp/applied.txt > /tmp/d3.out 2>&1 & sleep 9; pkill -f Worker; cat /tmp/d3.out
