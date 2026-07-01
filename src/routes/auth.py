from fastapi import APIRouter, status, Request, Depends
from fastapi.responses import JSONResponse
import logging

from .schemes.auth import RegisterRequest, LoginRequest, AuthResponse, UserProfileResponse
from controllers.AuthController import AuthController
from helpers.auth_dependency import require_auth

logger = logging.getLogger('uvicorn.error')

auth_router = APIRouter(
    prefix="/api/v1/auth",
    tags=["api_v1", "auth"]
)


@auth_router.post("/register", response_model=AuthResponse)
async def register_endpoint(request: Request, body: RegisterRequest):
    """Register a new user account."""
    try:
        auth_controller = AuthController()
        result = await auth_controller.register(
            db_client=request.app.mongo_db,
            first_name=body.first_name,
            last_name=body.last_name,
            email=body.email,
            password=body.password,
        )

        if not result["success"]:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"success": False, "error": result["error"]}
            )

        logger.info(f"New user registered: {body.email}")
        return result

    except Exception as e:
        logger.error(f"Registration error: {e}", exc_info=True)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"success": False, "error": "Registration failed. Please try again."}
        )


@auth_router.post("/login", response_model=AuthResponse)
async def login_endpoint(request: Request, body: LoginRequest):
    """Log in with email and password."""
    try:
        auth_controller = AuthController()
        result = await auth_controller.login(
            db_client=request.app.mongo_db,
            email=body.email,
            password=body.password,
        )

        if not result["success"]:
            return JSONResponse(
                status_code=status.HTTP_401_UNAUTHORIZED,
                content={"success": False, "error": result["error"]}
            )

        logger.info(f"User logged in: {body.email}")
        return result

    except Exception as e:
        logger.error(f"Login error: {e}", exc_info=True)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"success": False, "error": "Login failed. Please try again."}
        )


@auth_router.get("/me", response_model=UserProfileResponse)
async def me_endpoint(request: Request, user_payload: dict = Depends(require_auth)):
    """Get the current logged-in user profile."""
    try:
        from models.UserModel import UserModel
        user_model = await UserModel.create_instance(db_client=request.app.mongo_db)
        user = await user_model.get_user_by_id(user_payload["user_id"])
        if user:
            return {
                "id": str(user.id),
                "first_name": user.first_name,
                "last_name": user.last_name,
                "email": user.email,
            }
    except Exception as e:
        logger.error(f"Error fetching user profile: {e}")

    # Fallback to token data
    return {
        "id": user_payload["user_id"],
        "first_name": "",
        "last_name": "",
        "email": user_payload["email"],
    }
