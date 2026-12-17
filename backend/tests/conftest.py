import os

# Only the isolated test app uses the shared fixtures.
os.environ["CUBE_TEST_AUTH"] = "1"
os.environ.pop("CLERK_ISSUER", None)
