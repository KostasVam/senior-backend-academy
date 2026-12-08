import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'graph-traversal',
  title: 'Graph traversal: BFS, DFS and Dijkstra on one small graph',
  area: 'foundations',
  summary:
    'Step through breadth-first search, depth-first search and Dijkstra’s algorithm on the same weighted graph. Watch the queue, stack and priority list, and see which paths each one finds.',
  objectives: [
    { concept: 'graph-traversal', objective: 'gt-bfs-dfs' },
    { concept: 'graph-traversal', objective: 'gt-apply' },
  ],
  level: 2,
  minutes: 10,
  prerequisites: [],
  learn: [
    'How a queue makes BFS reach nodes in order of hop count, so it finds fewest-hop paths.',
    'How a stack makes DFS follow one path to its end before backtracking.',
    'Why DFS paths need not be short.',
    'How Dijkstra settles the nearest unsettled node and improves distances (relaxation).',
    'Why a direct edge is not always the shortest path.',
  ],
  assumptions: [
    'The graph is undirected and weighted; BFS and DFS ignore the weights.',
    'Dijkstra needs non-negative weights.',
    'Neighbours are taken in alphabetical order and Dijkstra ties go to the earlier letter, so each run is deterministic.',
  ],
  simplifications: [
    'One fixed graph of seven nodes, A to G.',
    'The priority queue is shown as a sorted list.',
    'There is no early stop at a target: each algorithm runs until every reachable node is done.',
    'DFS is the usual recursive version, shown with an explicit stack.',
  ],
  scenarios: ['bfs-from-a', 'dfs-from-a', 'dijkstra-from-a'],
  predictions: [
    {
      id: 'bfs-next',
      scenario: 'bfs-from-a',
      beforeStep: 1,
      prompt: 'BFS took A and discovered B and C, so the queue is B, C. Which node does it take next?',
      options: [
        { id: 'b', text: 'B: the oldest node in the queue.' },
        { id: 'c', text: 'C: it is the nearer node by edge weight.' },
        { id: 'd', text: 'D: it goes deeper first.' },
      ],
      answer: 'b',
      explanation:
        'BFS takes from the front of the queue, so nodes are finished in the order they were discovered. It ignores edge weights, so B comes before C even though the edge A–C is lighter (choosing the nearest by weight is Dijkstra, not BFS). D is not even in the queue yet; going deeper first is what DFS does.',
    },
    {
      id: 'g-hops',
      scenario: 'bfs-from-a',
      beforeStep: 4,
      prompt:
        'BFS has finished A, B, C and D and is about to take E, which is 2 hops from A and is adjacent to G. How many hops from A will G be?',
      options: [
        { id: '3', text: '3: A–C–E–G.' },
        { id: '2', text: '2.' },
        { id: '4', text: '4.' },
      ],
      answer: '3',
      explanation:
        'E is 2 hops from A, so a node first discovered from E is 3 hops away. G is not adjacent to anything closer, so 3 is the fewest hops. The answer 2 forgets the hop from E to G, and 4 would count a longer route (such as A–B–D–F–G), which BFS never reports because it reaches G first through E.',
    },
    {
      id: 'dfs-after-b',
      scenario: 'dfs-from-a',
      beforeStep: 1,
      prompt: 'DFS went from A to B. B has unvisited neighbours C and D. Which does it go to next?',
      options: [
        { id: 'c', text: 'C: the first unvisited neighbour in alphabetical order.' },
        { id: 'd', text: 'D: the neighbour on the heavier edge.' },
        { id: 'a', text: 'A: it goes back.' },
      ],
      answer: 'c',
      explanation:
        'DFS goes to the first unvisited neighbour of the newest node on the stack, and neighbours are taken alphabetically. It only backtracks when the newest node has none left; B still has C and D, so it does not go back to A. Edge weights play no part, so the heavier edge to D is not preferred.',
    },
    {
      id: 'b-distance',
      scenario: 'dijkstra-from-a',
      beforeStep: 1,
      prompt:
        'A is settled at 0, so B has distance 4 (direct edge) and C has 1. The next action settles C and relaxes its edges, including C–B with weight 2. What is the distance to B afterwards?',
      options: [
        { id: '3', text: '3: A–C–B is shorter than the direct edge.' },
        { id: '4', text: '4: the direct edge is kept.' },
        { id: '2', text: '2: only the last edge counts.' },
      ],
      answer: '3',
      explanation:
        'Going through C costs 1 + 2 = 3, which beats 4, so B improves. The direct edge is not always the shortest path. A distance is the sum of the whole path (the last edge alone, 2, is not it), and a known distance is replaced whenever a shorter path appears before the node is settled.',
    },
    {
      id: 'g-distance',
      scenario: 'dijkstra-from-a',
      beforeStep: 5,
      prompt:
        'E is settled at 9, so G has distance 16 (via E, weight 7). The next action settles F at 10 and relaxes F–G with weight 2. What is the distance to G afterwards?',
      options: [
        { id: '12', text: '12: 10 + 2 through F.' },
        { id: '16', text: '16: the first distance found stays.' },
        { id: '10', text: '10: G is as near as F.' },
      ],
      answer: '12',
      explanation:
        'The first distance found for a node may be improved until the node is settled. Through F it costs 10 + 2 = 12, which beats 16. G is settled last, at 12. The distance to G is the total along the path (F alone is 10), and the first distance found is only provisional.',
    },
  ],
  checks: ['algorithms-structures-018', 'algorithms-structures-008', 'algorithms-structures-003'],
  apply: [
    {
      kind: 'exercise',
      id: 'exercise-py-deploy-order',
      why: 'Model services as nodes and dependencies as directed edges (the simulation’s graph is undirected). Like BFS, work from a frontier of ready nodes and handle each edge once; a node that never becomes ready shows a cycle. Which structure holds the ready services when ties go alphabetically?',
    },
  ],
  references: [
    {
      title:
        'Introduction to Algorithms (Cormen, Leiserson, Rivest, Stein), chapters on elementary graph algorithms and single-source shortest paths',
      kind: 'book',
      locator: 'Elementary graph algorithms; single-source shortest paths',
    },
    {
      title: 'E. W. Dijkstra, A note on two problems in connexion with graphs (Numerische Mathematik, 1959)',
      kind: 'paper',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation'],
    fingerprint: 'ff49155a614bddf7',
    limitations:
      '2026-12-08: explanations revised in a feedback audit, checked by a separate model review (claims, references, explanation); no human review. Earlier 2026-12-07 source checks stand. Sources beyond those cited were not re-opened.',
  },
})
