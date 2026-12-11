"""Summarise jdk.ExecutionSample events from `jfr print --json --stack-depth 64` into self and total sample counts.

Without --stack-depth, jfr print keeps only the top five frames and inclusive counts come out too low."""
import json, sys, collections

data = json.load(open(sys.argv[1], encoding='utf8'))
events = data['recording']['events']
self_c, total_c, paths = collections.Counter(), collections.Counter(), collections.Counter()
n = 0
for e in events:
    frames = e['values']['stackTrace']['frames']
    names = [f"{f['method']['type']['name'].split('.')[-1]}.{f['method']['name']}" for f in frames]
    if not names:
        continue
    n += 1
    self_c[names[0]] += 1
    for name in set(names):
        total_c[name] += 1
    # a root-to-leaf path through application frames, cut to 4 frames for a text flame graph
    root = list(reversed(names))
    paths[' > '.join(root[:4])] += 1
print(f'samples: {n}')
print('\nTOTAL (inclusive) samples, top 12')
for k, v in total_c.most_common(12):
    print(f'{v:6d} {100*v/n:5.1f}%  {k}')
print('\nSELF samples, top 8')
for k, v in self_c.most_common(8):
    print(f'{v:6d} {100*v/n:5.1f}%  {k}')
print('\nPATHS (root first, 4 frames), top 6')
for k, v in paths.most_common(6):
    print(f'{v:6d} {100*v/n:5.1f}%  {k}')
