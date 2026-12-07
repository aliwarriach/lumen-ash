import uuid

from fastapi.testclient import TestClient

from tests.conftest import SwitchUser


def done_ids(client: TestClient) -> list[str]:
    return [i["id"] for m in client.get("/goethe").json() for i in m["items"] if i["done"]]


def test_ticks_are_saved_per_learner(client: TestClient, as_user: SwitchUser) -> None:
    ali, sara = uuid.uuid4(), uuid.uuid4()
    as_user(ali)
    modules = client.get("/goethe").json()
    assert [m["key"] for m in modules] == ["listening", "reading", "writing", "speaking"]
    assert done_ids(client) == []

    for _ in range(2):  # a repeated tick is not an error
        assert client.put("/goethe/hoeren-1", json={"completed": True}).json()["done"] is True
    assert done_ids(client) == ["hoeren-1"]
    assert client.put("/goethe/nope", json={"completed": True}).status_code == 404

    as_user(sara)
    assert done_ids(client) == []

    as_user(ali)
    client.put("/goethe/hoeren-1", json={"completed": False})
    assert done_ids(client) == []
