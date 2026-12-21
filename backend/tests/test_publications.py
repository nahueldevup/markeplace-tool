"""Tests de publicaciones, versiones e imágenes asignadas."""

from fastapi.testclient import TestClient

from app.models import ImageAsset


def _category(client: TestClient) -> dict:
    response = client.post(
        "/api/v1/categories",
        json={
            "name": "Indumentaria",
            "attributes": [
                {
                    "key": "talle",
                    "label": "Talle",
                    "type": "select",
                    "required": True,
                    "options": ["S", "M", "L"],
                }
            ],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _product(client: TestClient, category_id: int) -> dict:
    response = client.post(
        "/api/v1/products",
        json={"category_id": category_id, "name": "Campera térmica"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _variant(client: TestClient, product_id: int) -> dict:
    response = client.post(
        f"/api/v1/products/{product_id}/variants",
        json={"sku": "CAM-M", "attributes": {"talle": "M"}, "price": 25000},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _seller(client: TestClient) -> dict:
    response = client.post("/api/v1/sellers", json={"name": "Ana Pérez"})
    assert response.status_code == 201, response.text
    return response.json()


def _stock(client: TestClient, seller_id: int, variant_id: int) -> dict:
    response = client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_id,
            "variant_id": variant_id,
            "quantity": 5,
            "reason": "Conteo físico",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def _seed_image(db_session) -> int:
    asset = ImageAsset(
        original_filename="foto.jpg",
        original_path="images/originals/foto.jpg",
        processed_path="images/processed/foto.jpg",
        thumbnail_path="images/thumbnails/foto_thumb.jpg",
        original_format="JPEG",
        processed_format="JPEG",
        mime_type_original="image/jpeg",
        mime_type_processed="image/jpeg",
        original_size_bytes=1000,
        processed_size_bytes=900,
        thumbnail_size_bytes=500,
        width=100,
        height=100,
        original_sha256="a" * 64,
        processed_sha256="b" * 64,
        perceptual_hash="c" * 16,
        quality_report={},
        metadata_report={
            "exiftool_version": "13.25",
            "cleanup_tool": "exiftool",
            "cleanup_applied": True,
            "verified_clean": True,
            "original_immutable": True,
            "removed_fields": [],
            "sensitive_fields_found": [],
            "original_metadata": {},
            "processed_metadata": {},
        },
        warnings=[],
    )
    db_session.add(asset)
    db_session.commit()
    return asset.id


def test_publication_full_lifecycle_with_versioning_and_audit(
    db_client: TestClient, db_session
) -> None:
    image_id = _seed_image(db_session)
    category = _category(db_client)
    product = _product(db_client, category["id"])
    variant = _variant(db_client, product["id"])
    seller = _seller(db_client)
    _stock(db_client, seller["id"], variant["id"])

    created = db_client.post(
        "/api/v1/publications", json={"name": "Lote de verano", "description": "Descripción"}
    )
    assert created.status_code == 201, created.text
    publication = created.json()
    assert publication["status"] == "borrador"
    assert len(publication["versions"]) == 1
    assert publication["versions"][0]["version_number"] == 1

    updated = db_client.patch(
        f"/api/v1/publications/{publication['id']}",
        json={
            "product_id": product["id"],
            "seller_ids": [seller["id"]],
            "tags": ["invierno", "invierno"],
            "condition": "Nuevo",
            "reason": "Asignación inicial",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["product_id"] == product["id"]
    assert body["category_id"] == category["id"]
    assert body["seller_ids"] == [seller["id"]]
    assert body["tags"] == ["invierno"]
    assert body["condition"] == "Nuevo"
    assert len(body["versions"]) == 2

    assigned = db_client.post(
        f"/api/v1/publications/{publication['id']}/images",
        json={"image_ids": [image_id]},
    )
    assert assigned.status_code == 200, assigned.text
    assert len(assigned.json()["images"]) == 1

    issues = db_client.get(f"/api/v1/publications/{publication['id']}/issues").json()
    assert issues == []

    sent_review = db_client.post(
        f"/api/v1/publications/{publication['id']}/status",
        json={"status": "en_revision"},
    )
    assert sent_review.status_code == 200, sent_review.text
    assert sent_review.json()["status"] == "en_revision"

    listed = db_client.post(
        f"/api/v1/publications/{publication['id']}/status",
        json={"status": "lista_para_publicar"},
    )
    assert listed.status_code == 200, listed.text
    assert listed.json()["status"] == "lista_para_publicar"

    invalid = db_client.post(
        f"/api/v1/publications/{publication['id']}/status",
        json={"status": "en_revision"},
    )
    assert invalid.status_code == 409

    changes = db_client.get("/api/v1/audit/changes", params={"entity_type": "publication"}).json()
    fields = {item["field"] for item in changes["items"]}
    assert {
        "name",
        "description",
        "status",
        "product_id",
        "category_id",
        "seller_ids",
        "tags",
    } <= fields

    overview = db_client.get("/api/v1/overview").json()
    assert overview["publications_total"] == 1
    assert overview["publications_ready"] == 1


def test_publication_cannot_reach_lista_para_publicar_without_data(
    db_client: TestClient, db_session
) -> None:
    created = db_client.post("/api/v1/publications", json={"name": "Sin datos"})
    assert created.status_code == 201, created.text
    publication = created.json()

    issues = db_client.get(f"/api/v1/publications/{publication['id']}/issues").json()
    assert "No se asignó ninguna imagen a la publicación" in issues
    assert "Seleccioná un producto para la publicación" in issues
    assert "Seleccioná al menos un vendedor" in issues

    # Desde borrador solo se puede pasar a revisión (transición inválida -> 409).
    response = db_client.post(
        f"/api/v1/publications/{publication['id']}/status",
        json={"status": "lista_para_publicar"},
    )
    assert response.status_code == 409

    review = db_client.post(
        f"/api/v1/publications/{publication['id']}/status",
        json={"status": "en_revision"},
    )
    assert review.status_code == 200, review.text
    response = db_client.post(
        f"/api/v1/publications/{publication['id']}/status",
        json={"status": "lista_para_publicar"},
    )
    assert response.status_code == 422
    assert "Seleccioná un producto" in response.json()["detail"]
