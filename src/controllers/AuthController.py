from .BaseController import BaseController
from models.UserModel import UserModel
from models.db_schemes.user import User
import bcrypt
import jwt
import logging
from datetime import datetime, timedelta

logger = logging.getLogger('uvicorn.error')


class AuthController(BaseController):

    def __init__(self):
        super().__init__()
        self.jwt_secret = getattr(self.app_settings, 'JWT_SECRET', 'secretary-ai-secret-key-change-in-production')
        self.jwt_algorithm = "HS256"
        self.jwt_expiry_hours = getattr(self.app_settings, 'JWT_EXPIRY_HOURS', 72)

    def hash_password(self, password: str) -> str:
        salt = bcrypt.gensalt()
        hashed = bcrypt.hashpw(password.encode('utf-8'), salt)
        return hashed.decode('utf-8')

    def verify_password(self, password: str, hashed: str) -> bool:
        return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

    def create_token(self, user_id: str, email: str) -> str:
        payload = {
            "user_id": user_id,
            "email": email,
            "exp": datetime.utcnow() + timedelta(hours=self.jwt_expiry_hours),
            "iat": datetime.utcnow(),
        }
        return jwt.encode(payload, self.jwt_secret, algorithm=self.jwt_algorithm)

    def decode_token(self, token: str) -> dict:
        try:
            payload = jwt.decode(token, self.jwt_secret, algorithms=[self.jwt_algorithm])
            return payload
        except jwt.ExpiredSignatureError:
            logger.warning("JWT token expired")
            return None
        except jwt.InvalidTokenError as e:
            logger.warning(f"Invalid JWT token: {e}")
            return None

    async def register(self, db_client, first_name: str, last_name: str,
                       email: str, password: str) -> dict:
        user_model = await UserModel.create_instance(db_client=db_client)

        # Check if user already exists
        existing = await user_model.get_user_by_email(email)
        if existing:
            return {"success": False, "error": "Email already registered"}

        # Hash password and create user
        hashed_password = self.hash_password(password)
        user = User(
            first_name=first_name.strip(),
            last_name=last_name.strip(),
            email=email,
            password=hashed_password,
        )

        created_user = await user_model.create_user(user)
        token = self.create_token(
            user_id=str(created_user.id),
            email=created_user.email,
        )

        return {
            "success": True,
            "token": token,
            "user": {
                "id": str(created_user.id),
                "first_name": created_user.first_name,
                "last_name": created_user.last_name,
                "email": created_user.email,
            }
        }

    async def login(self, db_client, email: str, password: str) -> dict:
        user_model = await UserModel.create_instance(db_client=db_client)

        user = await user_model.get_user_by_email(email)
        if not user:
            return {"success": False, "error": "Invalid email or password"}

        if not self.verify_password(password, user.password):
            return {"success": False, "error": "Invalid email or password"}

        if not user.is_active:
            return {"success": False, "error": "Account is disabled"}

        token = self.create_token(
            user_id=str(user.id),
            email=user.email,
        )

        return {
            "success": True,
            "token": token,
            "user": {
                "id": str(user.id),
                "first_name": user.first_name,
                "last_name": user.last_name,
                "email": user.email,
            }
        }
