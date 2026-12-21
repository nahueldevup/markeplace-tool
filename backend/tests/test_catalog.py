from fastapi.testclient import TestClient


def _category_payload(name: str = "Indumentaria") -> dict:
    return {
        "name": name,
        "description": "Categoría de prueba",
        "attributes": [
            {
                "key": "talle",
                "label": "Talle",
                "type": "select",
                "required": True,
                "options": ["S", "M", "L"],
            },
            {"key": "color", "label": "Color", "type": "text", "required": False, "options": []},
            {
                "key": "peso_kg",
                "label": "Peso (kg)",
                "type": "number",
                "required": False,
                "options": [],
            },
            {
                "key": "impermeable",
                "label": "Impermeable",
                "type": "boolean",
                "required": False,
                "options": [],
            },
        ],
    }


def _create_category(client: TestClient, name: str = "Indumentaria") -> dict:
    response = client.post("/api/v1/categories", json=_category_payload(name))
    assert response.status_code == 201, response.text
    return response.json()


def _create_product(client: TestClient, category_id: int, name: str = "Campera") -> dict:
    response = client.post(
        "/api/v1/products",
        json={
            "category_id": category_id,
            "name": name,
            "brand": "Marca X",
            "reason": "Alta de prueba",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_category_crud_with_dynamic_attributes_and_audit(db_client: TestClient) -> None:
    category = _create_category(db_client)
    assert category["name"] == "Indumentaria"
    assert [item["key"] for item in category["attributes"]] == [
        "talle",
        "color",
        "peso_kg",
        "impermeable",
    ]
    assert category["product_count"] == 0

    duplicate = db_client.post("/api/v1/categories", json=_category_payload("indumentaria"))
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == "conflict"

    updated = db_client.patch(
        f"/api/v1/categories/{category['id']}",
        json={
            "description": "Descripción actualizada",
            "attributes": [
                {
                    "key": "talle",
                    "label": "Talle",
                    "type": "select",
                    "required": True,
                    "options": ["S", "M", "L", "XL"],
                },
                {
                    "key": "material",
                    "label": "Material",
                    "type": "text",
                    "required": False,
                    "options": [],
                },
            ],
            "reason": "Ajuste de atributos",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["description"] == "Descripción actualizada"
    assert [item["key"] for item in body["attributes"]] == ["talle", "material"]

    changes = db_client.get(
        "/api/v1/audit/changes",
        params={"entity_type": "category", "entity_id": category["id"]},
    ).json()
    assert changes["total"] >= 5
    attributes_change = next(item for item in changes["items"] if item["field"] == "attributes")
    assert attributes_change["author"] == "Operador de prueba"
    assert attributes_change["reason"] == "Ajuste de atributos"
    assert len(attributes_change["old_value"]) == 4
    assert len(attributes_change["new_value"]) == 2


def test_category_attribute_validation_errors(db_client: TestClient) -> None:
    select_without_options = db_client.post(
        "/api/v1/categories",
        json={
            "name": "Inválida",
            "attributes": [{"key": "talle", "label": "Talle", "type": "select", "options": []}],
        },
    )
    assert select_without_options.status_code == 422

    repeated_key = db_client.post(
        "/api/v1/categories",
        json={
            "name": "Repetida",
            "attributes": [
                {"key": "color", "label": "Color", "type": "text"},
                {"key": "color", "label": "Otro color", "type": "text"},
            ],
        },
    )
    assert repeated_key.status_code == 422

    options_on_text = db_client.post(
        "/api/v1/categories",
        json={
            "name": "Opciones inválidas",
            "attributes": [{"key": "color", "label": "Color", "type": "text", "options": ["Rojo"]}],
        },
    )
    assert options_on_text.status_code == 422

    invalid_key = db_client.post(
        "/api/v1/categories",
        json={
            "name": "Clave inválida",
            "attributes": [{"key": "Color Principal", "label": "Color", "type": "text"}],
        },
    )
    assert invalid_key.status_code == 422


def test_product_variant_validation_and_updates(db_client: TestClient) -> None:
    category = _create_category(db_client)
    product = _create_product(db_client, category["id"])
    assert product["is_active"] is True
    assert product["variants"] == []

    missing_required = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"attributes": {"color": "Rojo"}, "price": "1000"},
    )
    assert missing_required.status_code == 422
    assert "Talle" in missing_required.json()["detail"]

    unknown_attribute = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"attributes": {"talle": "M", "desconocido": "x"}},
    )
    assert unknown_attribute.status_code == 422

    invalid_select = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"attributes": {"talle": "XXL"}},
    )
    assert invalid_select.status_code == 422

    invalid_number = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"attributes": {"talle": "M", "peso_kg": "pesado"}},
    )
    assert invalid_number.status_code == 422

    variant_response = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={
            "sku": "CAM-M",
            "attributes": {"talle": "M", "color": "Negro", "peso_kg": 1.5, "impermeable": True},
            "price": 1500.5,
        },
    )
    assert variant_response.status_code == 201, variant_response.text
    variant = variant_response.json()
    assert variant["sku"] == "CAM-M"
    assert variant["attributes"] == {
        "talle": "M",
        "color": "Negro",
        "peso_kg": 1.5,
        "impermeable": True,
    }
    assert float(variant["price"]) == 1500.5
    assert variant["total_stock"] == 0
    assert variant["stock"] == []

    duplicate_sku = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"sku": "cam-m", "attributes": {"talle": "L"}},
    )
    assert duplicate_sku.status_code == 409

    update = db_client.patch(
        f"/api/v1/variants/{variant['id']}",
        json={
            "sku": "CAM-M-V2",
            "attributes": {"talle": "L", "color": ""},
            "price": None,
            "reason": "Corrección de talle",
        },
    )
    assert update.status_code == 200, update.text
    updated = update.json()
    assert updated["sku"] == "CAM-M-V2"
    assert updated["attributes"] == {"talle": "L"}
    assert updated["price"] is None

    archived = db_client.patch(
        f"/api/v1/variants/{variant['id']}",
        json={"is_active": False, "reason": "Discontinuada"},
    )
    assert archived.status_code == 200
    assert archived.json()["is_active"] is False

    detail = db_client.get(f"/api/v1/products/{product['id']}")
    assert detail.status_code == 200
    assert len(detail.json()["variants"]) == 1

    audit = db_client.get(
        "/api/v1/audit/changes",
        params={"entity_type": "product_variant", "entity_id": variant["id"]},
    ).json()
    fields = {item["field"] for item in audit["items"]}
    assert {"sku", "attributes", "price", "is_active"} <= fields
    assert all(item["reason"] for item in audit["items"])


def test_category_attribute_change_rejects_incompatible_variants(db_client: TestClient) -> None:
    category = _create_category(db_client)
    product = _create_product(db_client, category["id"])
    response = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"sku": "SKU-1", "attributes": {"talle": "M", "color": "Azul"}},
    )
    assert response.status_code == 201

    remove_talle = db_client.patch(
        f"/api/v1/categories/{category['id']}",
        json={
            "attributes": [
                {"key": "color", "label": "Color", "type": "text"},
                {"key": "material", "label": "Material", "type": "text"},
            ],
            "reason": "Intento de quitar talle",
        },
    )
    assert remove_talle.status_code == 409
    assert "variante" in remove_talle.json()["detail"]

    invalid_option = db_client.patch(
        f"/api/v1/categories/{category['id']}",
        json={
            "attributes": [
                {
                    "key": "talle",
                    "label": "Talle",
                    "type": "select",
                    "required": True,
                    "options": ["S", "L"],
                },
                {"key": "color", "label": "Color", "type": "text"},
            ]
        },
    )
    assert invalid_option.status_code == 409

    add_optional = db_client.patch(
        f"/api/v1/categories/{category['id']}",
        json={
            "attributes": [
                {
                    "key": "talle",
                    "label": "Talle",
                    "type": "select",
                    "required": True,
                    "options": ["S", "M", "L"],
                },
                {"key": "color", "label": "Color", "type": "text"},
                {"key": "material", "label": "Material", "type": "text"},
            ]
        },
    )
    assert add_optional.status_code == 200


def test_product_category_change_validates_variants_and_archive(db_client: TestClient) -> None:
    clothing = _create_category(db_client, "Indumentaria")
    footwear_response = db_client.post(
        "/api/v1/categories",
        json={
            "name": "Calzado",
            "attributes": [
                {
                    "key": "numero",
                    "label": "Número",
                    "type": "number",
                    "required": False,
                    "options": [],
                }
            ],
        },
    )
    assert footwear_response.status_code == 201
    footwear = footwear_response.json()
    product = _create_product(db_client, clothing["id"])
    variant = db_client.post(
        f"/api/v1/products/{product['id']}/variants",
        json={"sku": "P-1", "attributes": {"talle": "M"}},
    ).json()

    incompatible = db_client.patch(
        f"/api/v1/products/{product['id']}",
        json={"category_id": footwear["id"]},
    )
    assert incompatible.status_code == 409
    assert "no es compatible" in incompatible.json()["detail"]

    # Si el atributo deja de ser obligatorio y la variante no tiene valores, el cambio es posible.
    relax = db_client.patch(
        f"/api/v1/categories/{clothing['id']}",
        json={
            "attributes": [
                {
                    "key": "talle",
                    "label": "Talle",
                    "type": "select",
                    "required": False,
                    "options": ["S", "M", "L"],
                }
            ]
        },
    )
    assert relax.status_code == 200, relax.text
    cleared = db_client.patch(f"/api/v1/variants/{variant['id']}", json={"attributes": {}})
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["attributes"] == {}
    compatible = db_client.patch(
        f"/api/v1/products/{product['id']}",
        json={"category_id": footwear["id"], "name": "Zapatilla", "reason": "Recategorización"},
    )
    assert compatible.status_code == 200, compatible.text
    assert compatible.json()["category_name"] == "Calzado"

    archived = db_client.post(
        f"/api/v1/products/{product['id']}/archive", json={"reason": "Fuera de catálogo"}
    )
    assert archived.status_code == 200
    assert archived.json()["is_active"] is False

    active_only = db_client.get("/api/v1/products")
    assert active_only.status_code == 200
    assert active_only.json() == []

    with_inactive = db_client.get("/api/v1/products", params={"include_inactive": True})
    assert len(with_inactive.json()) == 1

    conflict = db_client.post(f"/api/v1/products/{product['id']}/archive", json={})
    assert conflict.status_code == 409

    reactivated = db_client.post(
        f"/api/v1/products/{product['id']}/reactivate", json={"reason": "Vuelve al catálogo"}
    )
    assert reactivated.status_code == 200
    assert reactivated.json()["is_active"] is True

    missing = db_client.get("/api/v1/products/99999")
    assert missing.status_code == 404
    assert missing.json()["code"] == "not_found"


def test_product_listing_filters_by_category_and_search(db_client: TestClient) -> None:
    clothing = _create_category(db_client, "Indumentaria")
    footwear = _create_category(db_client, "Calzado")
    _create_product(db_client, clothing["id"], "Campera térmica")
    _create_product(db_client, footwear["id"], "Zapatilla urbana")

    by_category = db_client.get("/api/v1/products", params={"category_id": footwear["id"]})
    assert [item["name"] for item in by_category.json()] == ["Zapatilla urbana"]

    by_search = db_client.get("/api/v1/products", params={"search": "térmica"})
    assert [item["name"] for item in by_search.json()] == ["Campera térmica"]

    categories = db_client.get("/api/v1/categories").json()
    counts = {item["name"]: item["product_count"] for item in categories}
    assert counts == {"Calzado": 1, "Indumentaria": 1}
