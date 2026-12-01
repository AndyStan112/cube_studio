import os
import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone
from typing import Literal

from bson import ObjectId
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field
from pymongo import AsyncMongoClient
from .domain import ALGORITHM_SETS, ALGORITHMS, CATALOG_BYTES, CATALOG_HASH, scramble
from .auth import current_user, router as auth_router
from .solver.router import router as solver_router, manager as solver_manager
from .diagnostics import router as diagnostics_router, initialize as initialize_diagnostics, retention_loop

@asynccontextmanager
async def lifespan(app):
    app.state.client = AsyncMongoClient(os.getenv("MONGO_URL", "mongodb://localhost:27017"), serverSelectionTimeoutMS=5000, tz_aware=True)
    app.state.db = app.state.client["cube_studio"]
    await app.state.db.solves.create_index([("user_id", 1), ("created_at", -1)])
    await app.state.db.solves.create_index([("user_id", 1), ("event", 1), ("created_at", -1)])
    await app.state.db.scrambles.create_index("expires_at", expireAfterSeconds=0)
    await initialize_diagnostics(app.state.db)
    retention_task = asyncio.create_task(retention_loop(app.state.db))
    try:
        yield
    finally:
        retention_task.cancel()
        with suppress(asyncio.CancelledError):
            await retention_task
    await solver_manager.close()
    await app.state.client.close()

app = FastAPI(title="Cube Studio API", version="0.1.0", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(solver_router)
app.include_router(diagnostics_router)

CubeEvent = Literal["333", "444", "555"]

class ScrambleInput(BaseModel):
    event: CubeEvent = "333"

class SolveInput(BaseModel):
    session_id: str | None = Field(default=None, max_length=100)
    cube: str | None = Field(default=None, max_length=100)
    cube_name: str | None = Field(default=None, max_length=100)
    method: str | None = Field(default=None, max_length=100)
    inspection_ms: int | None = Field(default=None, ge=0, le=86400000)
    scramble_id: str
    time_ms: int = Field(gt=0, le=86400000)
    penalty: Literal["none", "+2", "DNF"] = "none"

class PenaltyInput(BaseModel):
    penalty: Literal["none", "+2", "DNF"]

def oid(value):
    if not ObjectId.is_valid(value):
        raise HTTPException(422, "Invalid record ID")
    return ObjectId(value)

@app.get('/api/health')
async def health():
    await app.state.db.command("ping")
    return {"status": "ok"}

@app.get('/api/algorithm-catalog')
async def algorithm_catalog():
    return {"sets": ALGORITHM_SETS, "algorithms": [
        {**item, "set_ids": [membership["set_id"] for membership in item["memberships"]]}
        for item in ALGORITHMS
    ]}

@app.get('/api/algorithm-catalog/snapshot')
async def algorithm_catalog_snapshot():
    return Response(CATALOG_BYTES, media_type="application/json", headers={
        "X-Catalog-Hash": CATALOG_HASH,
        "Cache-Control": "no-store",
    })

@app.get('/api/algorithms')
async def algorithms():
    # Keep installed prototype clients working until they accept the PWA update.
    set_names = {item["id"]: item["name"] for item in ALGORITHM_SETS}
    return [
        {"id": item["id"], "name": item["name"], "description": item["description"],
         "set": set_names[item["memberships"][0]["set_id"]], "moves": item["variations"][0]["moves"]}
        for item in ALGORITHMS if item.get("puzzle_size", 3) == 3
    ]

@app.post('/api/scrambles', status_code=201)
async def new_scramble(data: ScrambleInput | None = None):
    event = data.event if data else "333"
    doc = {"moves": scramble(event=event), "event": event, "expires_at": datetime.now(timezone.utc) + timedelta(days=7)}
    result = await app.state.db.scrambles.insert_one(doc)
    return {"id": str(result.inserted_id), "moves": doc["moves"], "event": event}

@app.get('/api/solves')
async def solves(event: CubeEvent = "333", user=Depends(current_user)):
    query = {"user_id": user.id}
    if event == "333":
        query["$or"] = [{"event": "333"}, {"event": {"$exists": False}}]
    else:
        query["event"] = event
    docs = await app.state.db.solves.find(query).sort("created_at", -1).limit(1000).to_list(1000)
    return [serialize_solve(doc) for doc in docs]

def serialize_solve(doc):
    return {**{key: doc[key] for key in ("session_id", "cube", "cube_name", "method", "inspection_ms") if key in doc}, "id": str(doc["_id"]), "scramble": doc["scramble"], "event": doc.get("event", "333"), "time_ms": doc["time_ms"], "penalty": doc["penalty"], "created_at": doc["created_at"].isoformat()}

@app.post('/api/solves', status_code=201)
async def save_solve(data: SolveInput, user=Depends(current_user)):
    scramble_doc = await app.state.db.scrambles.find_one({"_id": oid(data.scramble_id), "expires_at": {"$gt": datetime.now(timezone.utc)}})
    if not scramble_doc:
        raise HTTPException(422, "Scramble expired. Generate a new one.")
    doc = {"user_id": user.id, "scramble": scramble_doc["moves"], "event": scramble_doc.get("event", "333"), "time_ms": data.time_ms, "penalty": data.penalty, "created_at": datetime.now(timezone.utc)}
    doc.update(data.model_dump(include={"session_id", "cube", "cube_name", "method", "inspection_ms"}, exclude_none=True))
    doc["_id"] = (await app.state.db.solves.insert_one(doc)).inserted_id
    return serialize_solve(doc)

@app.patch('/api/solves/{solve_id}')
async def edit_penalty(solve_id: str, data: PenaltyInput, user=Depends(current_user)):
    result = await app.state.db.solves.update_one({"_id": oid(solve_id), "user_id": user.id}, {"$set": {"penalty": data.penalty}})
    if not result.matched_count:
        raise HTTPException(404, "Solve not found")
    return {"status": "ok"}

@app.delete('/api/solves/{solve_id}', status_code=204)
async def delete_solve(solve_id: str, user=Depends(current_user)):
    result = await app.state.db.solves.delete_one({"_id": oid(solve_id), "user_id": user.id})
    if not result.deleted_count:
        raise HTTPException(404, "Solve not found")

class ResetInput(BaseModel):
    confirmation: Literal["DELETE ALL DATA"]

@app.post('/api/data/reset', status_code=204)
async def reset_data(data: ResetInput, user=Depends(current_user)):
    await app.state.db.solves.delete_many({"user_id": user.id})
