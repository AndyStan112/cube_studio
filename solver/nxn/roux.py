"""Roux teaching actions; no unrestricted solution is substituted for a stage."""
from heapq import heappop, heappush
from itertools import count
from model import apply
from beginner import Lesson, EDGES, CORNERS, HOME, alg, inverse, piece_positions, sequence_permutation

REQUIRED = ['loading-spot', 'first-block', 'slice-turns', 'second-block', 'sune', 'j-perm', 'roux-arrow', 'roux-lr', 'roux-finish']


def shortest(value, slots, actions, locked=(), goal=None, destination=None, locked_states=None):
    """Dijkstra by turn count, retaining protected pieces at named action boundaries."""
    slots = list(locked) + list(slots)
    start = piece_positions(value, slots)
    target = tuple(i for slot in slots for i in slot)
    if destination is not None:
        target = piece_positions(destination, slots)
    n = sum(map(len, locked))
    goal = goal or (lambda state: state == target)
    transforms = [sequence_permutation(tuple(m)) for _, m in actions]
    queue, serial = [(0, 0, start)], count(1)
    costs, parents = {start: 0}, {start: None}
    while queue:
        cost, _, state = heappop(queue)
        if cost != costs[state]:
            continue
        if goal(state):
            result = []
            while parents[state] is not None:
                previous, index = parents[state]
                result.append(actions[index])
                state = previous
            return result[::-1]
        for index, p in enumerate(transforms):
            nxt = tuple(p[i] for i in state)
            distance = cost + len(actions[index][1])
            protected = nxt[:n] in locked_states if locked_states is not None else nxt[:n] == target[:n]
            if not protected or distance >= costs.get(nxt, float('inf')):
                continue
            costs[nxt] = distance
            parents[nxt] = state, index
            heappush(queue, (distance, next(serial), nxt))
    raise ValueError('No route using the learned Roux actions.')


def turns(faces, name):
    return [alg(name, f+s) for f in faces for s in ('', "'", '2')]


def plan_roux(value, known=None):
    if known is not None:
        missing = [s for s in REQUIRED if s not in known and not (s == 'loading-spot' and 'two-lines' in known)]
        if missing:
            raise ValueError('Learn these Roux skills first: ' + ', '.join(missing))
    lesson = Lesson(value)
    def fixed(slots):
        return all(lesson.value[i] == HOME[i] for slot in slots for i in slot)
    def run(slots, actions, locked=(), name=None):
        for title, moves in shortest(lesson.value, slots, actions, locked):
            lesson.add(name or title, moves, 'Complete this action before checking the protected pieces. Choose the fewest turns among the available teaching actions.')
    left = [EDGES[6], CORNERS[5], EDGES[9], CORNERS[6], EDGES[10]]
    right = [EDGES[4], CORNERS[4], EDGES[8], CORNERS[7], EDGES[11]]
    def loading():
        run([EDGES[6]], turns('URFDLB', 'Place the left base edge'))
        # Form a connected pair in the loading spot, then join it to DL.
        for corner, edge, face in [(CORNERS[5], EDGES[9], 'F'), (CORNERS[6], EDGES[10], "B'")]:
            if fixed([corner,edge]):
                continue
            target = piece_positions(apply(HOME, inverse([face])[0], 3), [corner, edge])
            actions = turns('URFB' if face == 'F' else 'URB', 'Pair setup') + (turns(['2L'], 'Middle-slice setup') if face != 'F' else [])
            path = shortest(lesson.value, [corner, edge], actions, goal=lambda state: state == target)
            moves = [m for _, sequence in path for m in sequence]
            lesson.add('Loading spot · connect pair', moves, 'Connect the matching corner and edge in the workspace before joining the pair to the base edge.')
            lesson.add('Loading spot · join pair to base', [face], 'Insert the connected pair against the left base edge.')
    def lines():
        run([EDGES[6]], turns('URFDLB', 'Place the left base edge'))
        run([CORNERS[5], CORNERS[6]], turns('URFB', 'Build the bottom three-piece line'), [EDGES[6]])
        lesson.add('Lift the completed line', ['L2'], 'Keep the three-piece line together above the middle line while preparing the join.')
        destination = apply(HOME, 'L2', 3)
        # Keep the first line rigid while preparing the other. The 24 proper
        # rotations describe every intact position/orientation of that line.
        locked = [EDGES[6], CORNERS[5], CORNERS[6]]
        orientations, queue = {HOME}, [HOME]
        for state in queue:
            for move in ('x','y','z'):
                nxt = apply(state,move,3)
                if nxt not in orientations:
                    orientations.add(nxt)
                    queue.append(nxt)
        intact = {piece_positions(state,locked) for state in orientations}
        path = shortest(lesson.value,[EDGES[9],EDGES[10]],turns('URFDLB','Prepare the second line'),locked,
                        destination=destination,locked_states=intact)
        lesson.add('Two lines · prepare the second line', [m for _,sequence in path for m in sequence],
                   'Keep the completed three-piece line intact while building the matching middle line.')
        lesson.add('Two lines · join', ['L2'], 'Join the intact three-piece lines into the left 1×2×3 block.')
    def first():
        candidates = []
        original = lesson.value
        loading_allowed = known is None or 'loading-spot' in known
        for allowed, build in [(loading_allowed, loading), (known is None or 'two-lines' in known, lines)]:
            if not allowed:
                continue
            lesson.value, lesson.notation, lesson.chunks = original, [], []
            build()
            candidates.append((len(lesson.notation), lesson.value, lesson.notation, lesson.chunks))
        _, lesson.value, lesson.notation, lesson.chunks = min(candidates, key=lambda x:x[0])
    if fixed(left):
        first = lambda: None
    lesson.stage('roux-first-block', 'First block', 'Build a left 1×2×3 block using a learned route.', 'The left base and both corner-edge pairs match their centers.', first, lambda:fixed(left))
    def second():
        run([EDGES[4]], turns('RU', 'Place the right base edge') + turns(['2L'], 'Middle-slice setup'))
        for corner, edge, direction in [(CORNERS[4], EDGES[8], ''), (CORNERS[7], EDGES[11], "'")]:
            actions = turns('U', 'Top setup') + turns(['2L'], 'Middle-slice setup')
            for d in (["'"] if direction else ['', "'", '2']):
                for u in ('U', "U'", 'U2'):
                    setup = ['R'+d]
                    actions.append(('Second block · load and insert pair', setup + [u] + inverse(setup)))
            protected = [EDGES[4]] + ([CORNERS[4], EDGES[8]] if direction else [])
            run([corner,edge], actions, protected)
    lesson.stage('roux-second-block', 'Second block', 'Use the free R, U and middle layers to pair the right pieces.', 'Both side blocks are solved.', second, lambda:fixed(left+right))
    top = turns('U', 'Top setup')
    sune = alg('Sune · orient corners', "R U R' U R U2 R'")
    j = alg('J perm · place corners', "R U R' F' R U R' U' R' F R2 U' R'")
    learned_cmll = []
    if known is not None:
        import json
        from pathlib import Path
        learned_cmll = [(a['name'],a['moves']) for a in json.loads(Path(__file__).with_name('cmll.json').read_text()) if a['skill'] in known]
    direct = None
    if learned_cmll:
        orientation = shortest(lesson.value,CORNERS[:4],top+[sune],goal=lambda s:all(s[i]<9 for i in range(0,12,3)))
        oriented = lesson.value
        for _, sequence in orientation:
            for move in sequence:
                oriented = apply(oriented,move,3)
        two_look = orientation + shortest(oriented,CORNERS[:4],top+[j])
        candidate = shortest(lesson.value,CORNERS[:4],top+[sune,j]+learned_cmll)
        if sum(len(m) for _,m in candidate) < sum(len(m) for _,m in two_look):
            direct = candidate
    def orient():
        path = direct if direct is not None else shortest(lesson.value, CORNERS[:4], top+[sune], goal=lambda s: all(s[i] < 9 for i in range(0,12,3)))
        for title, moves in path:
            lesson.add(title,moves,'Recognize the corner stickers and use this learned CMLL action. Ignore top edges.' if direct is not None else 'Recognize the yellow corner pattern; use Sune and top setups. Ignore the top edges.')
    lesson.stage('roux-corner-orientation', 'CMLL · learned sequence' if direct is not None else 'CMLL · orient corners', 'Recognize corner orientation, ignoring edges.', 'All four top corner stickers face up; both blocks are restored.', orient, lambda:fixed(left+right) and all(lesson.value[i]=='U' for i in (0,2,6,8)))
    lesson.stage('roux-corner-permutation', 'CMLL · place corners', 'Match side stickers and place the corners.', 'All corners and both side blocks are solved.', lambda:run(CORNERS[:4],top+[j]), lambda:fixed(left+right+CORNERS))
    # The LSE group is small enough to search directly. Include centers in the
    # state, because an M-slice finish must restore their reference too.
    from collections import deque
    actions = turns(['U','2L'], 'Last six edges')
    start = lesson.value
    queue, parents = deque([HOME]), {HOME:None}
    while start not in parents:
        state = queue.popleft()
        for _, moves in actions:
            nxt = apply(state,moves[0],3)
            if nxt not in parents:
                parents[nxt] = state, inverse(moves)[0]
                queue.append(nxt)
    path, state = [], start
    while parents[state] is not None:
        state, move = parents[state]
        path.append(move)
    lesson.stage('roux-last-six-edges', 'Last six edges', 'Use only U and the middle slice to finish edges and align centers.', 'All six faces, including centers, are solved.', lambda:lesson.add('LSE · U and middle slice',path,'2L is the middle slice (M), viewed from the left. Keep both side blocks intact.'), lambda:lesson.value==HOME)
    result = lesson.result('roux')
    result['known_techniques'] = known
    return result
