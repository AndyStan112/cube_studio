"""Learned-action boundaries, real Roux checkpoints and process propagation."""
import importlib.util
import json
from pathlib import Path
import random
import sys
import time
import pytest
from fastapi import HTTPException

ROOT = Path(__file__).parents[2]
sys.path.insert(0,str(ROOT/'solver/nxn'))
from roux import plan_roux, REQUIRED
from beginner import plan, CORNERS, EDGES, HOME, inverse
from model import apply, solved
from app.solver.schemas import Request, validate_request
from test_solver import payload, client, Worker


def replay(value,moves):
    for move in moves:
        value=apply(value,move,3)
    return value


def fixed(value,slots):
    return all(value[i]==HOME[i] for slot in slots for i in slot)


@pytest.mark.parametrize('route',['loading-spot','two-lines','both'])
def test_roux_learned_routes_and_checkpoints(route):
    known=[s for s in REQUIRED if s!='loading-spot']+(['loading-spot','two-lines'] if route=='both' else [route])
    randomizer=random.Random(44)
    for _ in range(8):
        value=replay(HOME,[randomizer.choice('URFDLB')+randomizer.choice(['',"'",'2']) for _ in range(25)])
        result=plan_roux(value,known)
        assert replay(value,result['notation'])==HOME
        left=[EDGES[6],CORNERS[5],EDGES[9],CORNERS[6],EDGES[10]]
        right=[EDGES[4],CORNERS[4],EDGES[8],CORNERS[7],EDGES[11]]
        for index,stage in enumerate(result['stages']):
            end=replay(value,result['notation'][:stage['end']])
            assert fixed(end,left)
            if index>=1:assert fixed(end,right)
            if index>=2:assert all(end[i]=='U' for i in (0,2,6,8))
            if index>=3:assert fixed(end,CORNERS)
            assert stage['verified'] and stage['skipped']==(stage['start']==stage['end'])
        for chunk in result['chunks']:
            if chunk['name']=='Loading spot · join pair to base':
                before=replay(value,result['notation'][:chunk['start']])
                move=result['notation'][chunk['start']]
                pair=[CORNERS[5],EDGES[9]] if move=='F' else [CORNERS[6],EDGES[10]]
                expected=replay(HOME,inverse([move]))
                from beginner import piece_positions
                assert piece_positions(before,pair)==piece_positions(expected,pair)
            if chunk['name']=='Two lines · join':
                before=replay(value,result['notation'][:chunk['start']])
                assert fixed(replay(before,['L2']),left)
        names=' '.join(c['name'] for c in result['chunks'])
        if route=='loading-spot':assert 'Two lines' not in names
        if route=='two-lines':assert 'Loading spot' not in names
        assert result['optimality']=='unproved'


def test_optional_route_is_selected_only_when_shorter():
    value=replay(HOME,"R U F2 B L' D R2 U2".split())
    loading=plan_roux(value,REQUIRED)
    lines=plan_roux(value,[s for s in REQUIRED if s!='loading-spot']+['two-lines'])
    both=plan_roux(value,REQUIRED+['two-lines'])
    assert both['stages'][0]['end']==min(loading['stages'][0]['end'],lines['stages'][0]['end'])


def test_learned_cmll_algorithms_match_catalog_and_preserve_blocks():
    catalog=json.loads((ROOT/'frontend/src/lib/algorithmCatalog.json').read_text())
    manifest=json.loads((ROOT/'solver/nxn/cmll.json').read_text())
    cmll=[a for a in catalog['algorithms'] if any(m['set_id']=='cmll' for m in a['memberships'])]
    assert len(cmll)==len(manifest)
    for item,a in zip(manifest,cmll):
        assert item['name']==a['name']
        assert item['skill']=='study-cmll-'+next(m for m in a['memberships'] if m['set_id']=='cmll')['section_ids'][0]
        expected=replay(HOME,a['variations'][0]['moves'].split())
        assert replay(HOME,item['moves'])==expected
    # Pi is an optional full-CMLL upgrade; it cannot appear without its pass.
    item=next(a for a in manifest if a['skill']=='study-cmll-pi')
    value=replay(HOME,inverse(item['moves']))
    basic=plan_roux(value,REQUIRED)
    upgraded=plan_roux(value,REQUIRED+[item['skill']])
    assert upgraded['stages'][3]['end'] <= basic['stages'][3]['end']
    assert replay(value,upgraded['notation'])==HOME
    assert all(c['name']!=item['name'] for c in basic['chunks'])


def test_synced_beginner_uses_the_curriculum_finish():
    known=['white-cross','white-corners','middle-edges','yellow-cross','sune','j-perm','beginner-finish']
    r=random.Random(73)
    for _ in range(10):
        value=replay(HOME,[r.choice('URFDLB')+r.choice(['',"'",'2']) for _ in range(25)])
        result=plan(value,known)
        assert replay(value,result['notation'])==HOME
        assert result['stages'][-1]['id']=='yellow-edge-finish'
        assert not any('Corner twist' in c['name'] for c in result['chunks'])


@pytest.mark.parametrize('method',['roux','beginner'])
def test_sync_boundary_blocks_missing_skills_and_forwards_passes(monkeypatch,method):
    data=payload()
    known=REQUIRED if method=='roux' else ['white-cross','white-corners','middle-edges','yellow-cross','sune','j-perm','beginner-finish']
    data['solver'].update(method=method,objective='solution',known_techniques=[])
    with pytest.raises(HTTPException) as error:validate_request(Request.model_validate(data))
    assert error.value.detail['code']=='missing_techniques'
    data['solver']['known_techniques']=known
    validate_request(Request.model_validate(data))
    worker=Worker(); c,_=client(monkeypatch,worker)
    with c:
        assert c.post('/api/solver/jobs',json=data).status_code==202
        for _ in range(50):
            if any(m=='POST' for m,_,_ in worker.calls):break
            time.sleep(.01)
        assert next(d for m,_,d in worker.calls if m=='POST')['known_techniques']==known
    data['solver']['method']='unrestricted';data['solver']['objective']='optimal'
    with pytest.raises(HTTPException):validate_request(Request.model_validate(data))


def test_real_roux_process_receives_technique_restrictions():
    spec=importlib.util.spec_from_file_location('roux_worker',ROOT/'solver/nxn/worker.py')
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    value=replay(HOME,"R U F' B2 R D U2".split())
    job=module.BigJob({'id':'roux','facelets':value,'method':'roux','known_techniques':REQUIRED,'budget_ms':10000},3)
    job.thread.join(timeout=12)
    state=job.view()
    assert state['status']=='complete',state
    assert state['solution']['known_techniques']==REQUIRED
    assert replay(value,state['solution']['notation'])==HOME
    assert all('Two lines' not in c['name'] for c in state['solution']['chunks'])
    assert all(s['skipped'] for s in plan_roux(HOME,REQUIRED)['stages'])
