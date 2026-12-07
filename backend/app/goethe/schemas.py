from pydantic import BaseModel


class GoetheItemOut(BaseModel):
    id: str
    title: str
    detail: str
    url: str
    source: str
    group: str
    in_app: bool
    done: bool


class GoetheModuleOut(BaseModel):
    key: str
    title: str
    english: str
    items: list[GoetheItemOut]


class GoetheDoneIn(BaseModel):
    completed: bool
