"""Verify Clerk session tokens before accessing user-owned data."""
import os

import jwt
from starlette.concurrency import run_in_threadpool
from dataclasses import dataclass
from typing import Protocol

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


@dataclass(frozen=True)
class Identity:
    id: str
    name: str
    email: str


class AuthProvider(Protocol):
    async def authenticate(self, token: str) -> Identity | None: ...


DEMO_USERS = (
    Identity("demo-andy", "Andy", "andy@example.com"),
    Identity("demo-alex", "Alex", "alex@example.com"),
    Identity("demo-sam", "Sam", "sam@example.com"),
)


class MockAuthProvider:
    async def authenticate(self, token: str) -> Identity | None:
        return next((user for user in DEMO_USERS if token == f"mock:{user.id}"), None)


class ClerkAuthProvider:
    def __init__(self, issuer: str):
        self.issuer = issuer.rstrip("/")
        self.keys = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", timeout=5) if issuer else None
        self.origins = os.getenv("CLERK_AUTHORIZED_PARTIES", "http://localhost:5173,http://127.0.0.1:5173").split(",")

    async def authenticate(self, token: str) -> Identity | None:
        if not self.keys:
            return None
        try:
            if jwt.get_unverified_header(token).get("alg") != "RS256":
                return None
            key = await run_in_threadpool(self.keys.get_signing_key_from_jwt, token)
            claims = jwt.decode(token, key.key, algorithms=["RS256"], issuer=self.issuer,
                                audience=os.getenv("CLERK_AUDIENCE"),
                                options={"require": ["exp", "iat", "nbf", "sub", "sid", "azp"]})
        except jwt.PyJWKClientConnectionError as exc:
            raise HTTPException(503, "Unable to verify session") from exc
        except jwt.PyJWTError:
            return None
        if claims["azp"] not in self.origins or claims.get("sts") == "pending" or not claims["sub"]:
            return None
        return Identity(claims["sub"], claims.get("name", ""), claims.get("email", ""))


issuer = os.getenv("CLERK_ISSUER", "")
test_auth = not issuer and os.getenv("CUBE_TEST_AUTH") == "1"
_provider: AuthProvider = MockAuthProvider() if test_auth else ClerkAuthProvider(issuer)
_bearer = HTTPBearer(auto_error=False)


def get_auth_provider() -> AuthProvider:
    return _provider


async def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    provider: AuthProvider = Depends(get_auth_provider),
) -> Identity:
    token = credentials.credentials if credentials else None
    user = await provider.authenticate(token) if token else None
    if user is None:
        raise HTTPException(401, "Sign in to continue")
    return user


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/config")
async def public_config():
    key = os.getenv("CLERK_PUBLISHABLE_KEY", "")
    enabled = issuer and key.startswith(("pk_live_", "pk_test_"))
    return {"publishableKey": key if enabled else None}


if test_auth:
    @router.get("/users")
    async def demo_users():
        return DEMO_USERS


@router.get("/me")
async def me(user: Identity = Depends(current_user)):
    return user
