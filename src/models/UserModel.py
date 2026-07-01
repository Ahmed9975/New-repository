from .BaseDataModel import BaseDataModel
from .db_schemes.user import User
from .enums.DataBaseEnum import DataBaseEnum


class UserModel(BaseDataModel):

    def __init__(self, db_client: object):
        super().__init__(db_client=db_client)
        self.collection = self.db_client[DataBaseEnum.COLLECTION_USER_NAME.value]

    @classmethod
    async def create_instance(cls, db_client: object):
        instance = cls(db_client)
        await instance.init_collection()
        return instance

    async def init_collection(self):
        all_collections = await self.db_client.list_collection_names()
        if DataBaseEnum.COLLECTION_USER_NAME.value not in all_collections:
            self.collection = self.db_client[DataBaseEnum.COLLECTION_USER_NAME.value]
            indexes = User.get_indexes()
            for index in indexes:
                await self.collection.create_index(
                    index["key"],
                    name=index["name"],
                    unique=index["unique"]
                )

    async def create_user(self, user: User):
        result = await self.collection.insert_one(
            user.dict(by_alias=True, exclude_unset=True)
        )
        user.id = result.inserted_id
        return user

    async def get_user_by_email(self, email: str):
        doc = await self.collection.find_one({"email": email.lower().strip()})
        if doc:
            return User(**doc)
        return None

    async def get_user_by_id(self, user_id):
        from bson.objectid import ObjectId
        if isinstance(user_id, str):
            user_id = ObjectId(user_id)
        doc = await self.collection.find_one({"_id": user_id})
        if doc:
            return User(**doc)
        return None
