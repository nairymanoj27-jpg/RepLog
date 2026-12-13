from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class MuscleGroupBrief(BaseModel):
    id: str
    slug: str
    name: str


class Paginated(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int
