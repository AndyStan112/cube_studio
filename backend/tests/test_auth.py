from fastapi.testclient import TestClient

from app.auth import Identity, get_auth_provider
from app.main import app


def test_mock_auth_has_no_password_or_registration_flow():
    client = TestClient(app)
    users = client.get('/api/auth/users').json()
    assert [user['name'] for user in users] == ['Andy', 'Alex', 'Sam']
    for user in users:
        response = client.get('/api/auth/me', headers={'Authorization': f"Bearer mock:{user['id']}"})
        assert response.json() == user
    for token in (None, 'mock:unknown', 'legacy-session', 'demo-andy'):
        headers = {'Authorization': f'Bearer {token}'} if token else {}
        assert client.get('/api/auth/me', headers=headers).status_code == 401
    for route in ('register', 'login', 'logout'):
        assert client.post(f'/api/auth/{route}', json={}).status_code == 404


def test_auth_provider_can_be_replaced_without_changing_routes():
    class ExternalProvider:
        async def authenticate(self, token):
            return Identity('external-subject', 'External user', 'external@example.com') if token == 'verified-token' else None

    app.dependency_overrides[get_auth_provider] = lambda: ExternalProvider()
    try:
        client = TestClient(app)
        response = client.get('/api/auth/me', headers={'Authorization': 'Bearer verified-token'})
        assert response.json()['id'] == 'external-subject'
        assert client.get('/api/auth/me', headers={'Authorization': 'Bearer mock:demo-andy'}).status_code == 401
    finally:
        app.dependency_overrides.pop(get_auth_provider)


def test_clerk_session_verification(monkeypatch):
    import asyncio
    import time
    from types import SimpleNamespace

    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from app.auth import ClerkAuthProvider

    monkeypatch.delenv("CLERK_AUDIENCE", raising=False)
    monkeypatch.setenv("CLERK_AUTHORIZED_PARTIES", "http://localhost:5173")
    provider = ClerkAuthProvider("https://example.test")
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(provider.keys, "get_signing_key_from_jwt",
                        lambda token: SimpleNamespace(key=key.public_key()))
    now = int(time.time())
    claims = dict(iss=provider.issuer, sub="user_123", sid="sess_1",
                  exp=now+60, iat=now, nbf=now, azp="http://localhost:5173")

    def verify(**changes):
        token = jwt.encode(claims | changes, key, algorithm="RS256")
        return asyncio.run(provider.authenticate(token))

    assert verify().id == "user_123"
    assert verify(exp=now-1) is None
    assert verify(iss="https://other.test") is None
    assert verify(azp="https://other.test") is None
    assert verify(sts="pending") is None
    assert verify(aud="other") is None
    assert asyncio.run(provider.authenticate("mock:demo-andy")) is None


def test_public_config_exposes_only_configured_publishable_key(monkeypatch):
    from app import auth

    client = TestClient(app)
    monkeypatch.setenv("CLERK_PUBLISHABLE_KEY", "pk_live_example")
    monkeypatch.setenv("CLERK_SECRET_KEY", "private")
    assert client.get("/api/auth/config").json() == {"publishableKey": None}
    monkeypatch.setattr(auth, "issuer", "https://example.test")
    assert client.get("/api/auth/config").json() == {"publishableKey": "pk_live_example"}
    monkeypatch.setenv("CLERK_PUBLISHABLE_KEY", "sk_live_invalid")
    assert client.get("/api/auth/config").json() == {"publishableKey": None}
