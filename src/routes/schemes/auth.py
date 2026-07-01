from pydantic import BaseModel, Field
from typing import Optional, Dict


class RegisterRequest(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=50)
    last_name: str = Field(..., min_length=1, max_length=50)
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=6)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=6)


class AuthResponse(BaseModel):
    success: bool
    token: Optional[str] = None
    user: Optional[Dict] = None
    error: Optional[str] = None


class UserProfileResponse(BaseModel):
    id: str
    first_name: str
    last_name: str
    email: str
