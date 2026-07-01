"""
FastAPI dependency for JWT authentication.
Use this to protect any route that requires a logged-in user.

Usage:
    @router.get("/protected")
    async def protected_route(user_payload: dict = Depends(require_auth)):
        user_id = user_payload["user_id"]
        ...
"""

from fastapi import Request, HTTPException, status
from controllers.AuthController import AuthController


async def require_auth(request: Request) -> dict:
    """
    Extract and validate the JWT token from the Authorization header.
    Returns the decoded token payload (user_id, email).
    Raises HTTP 401 if missing or invalid.
    """
    auth_header = request.headers.get("Authorization", "")

    if not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = auth_header.split(" ", 1)[1]
    auth_controller = AuthController()
    payload = auth_controller.decode_token(token)

    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return payload
