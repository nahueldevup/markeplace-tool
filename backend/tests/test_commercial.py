from fastapi.testclient import TestClient


def _setup_variant(client: TestClient, name: str = "Campera", talle: str = "M") -> dict:
    category = client.post(
        "/api/v1/categories",
        json={
            "name": f"Categoría {name}",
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
    assert category.status_code == 201, category.text
    product = client.post(
        "/api/v1/products",
        json={"category_id": category.json()["id"], "name": name},
    )
    assert product.status_code == 201, product.text
    variant = client.post(
        f"/api/v1/products/{product.json()['id']}/variants",
        json={"sku": f"{name}-{talle}", "attributes": {"talle": talle}, "price": 2500},
    )
    assert variant.status_code == 201, variant.text
    return {
        "category": category.json(),
        "product": product.json(),
        "variant": variant.json(),
    }


def test_sellers_groups_locations_dynamic_and_state(db_client: TestClient) -> None:
    sellers = []
    for index in range(25):
        response = db_client.post(
            "/api/v1/sellers",
            json={
                "name": f"Vendedor {index:02d}",
                "contact_name": "Contacto",
                "phone": f"+54 11 5555-{index:04d}",
                "email": f"v{index}@example.com",
                "reason": "Alta masiva de prueba",
            },
        )
        assert response.status_code == 201, response.text
        sellers.append(response.json())
    # Supera el ejemplo ilustrativo de 20 vendedores sin límites codificados.
    assert len(sellers) == 25
    assert db_client.get("/api/v1/sellers").json().__len__() == 25

    group = db_client.post(
        "/api/v1/seller-groups",
        json={
            "name": "Zona norte",
            "description": "Grupo configurable",
            "seller_ids": [sellers[0]["id"], sellers[1]["id"]],
            "reason": "Agrupación inicial",
        },
    )
    assert group.status_code == 201, group.text
    group_body = group.json()
    assert [seller["name"] for seller in group_body["sellers"]] == [
        "Vendedor 00",
        "Vendedor 01",
    ]

    duplicate_group = db_client.post("/api/v1/seller-groups", json={"name": "zona norte"})
    assert duplicate_group.status_code == 409

    updated_group = db_client.patch(
        f"/api/v1/seller-groups/{group_body['id']}",
        json={
            "description": "Cobertura ampliada",
            "seller_ids": [sellers[0]["id"], sellers[2]["id"]],
            "reason": "Cambio de integrantes",
        },
    )
    assert updated_group.status_code == 200, updated_group.text
    assert {seller["id"] for seller in updated_group.json()["sellers"]} == {
        sellers[0]["id"],
        sellers[2]["id"],
    }

    # Actualizar grupos desde el vendedor también modifica la membresía auditada.
    seller_update = db_client.patch(
        f"/api/v1/sellers/{sellers[1]['id']}",
        json={
            "contact_name": "Nuevo contacto",
            "group_ids": [group_body["id"]],
            "reason": "Incorpora al grupo",
        },
    )
    assert seller_update.status_code == 200, seller_update.text
    assert [item["name"] for item in seller_update.json()["groups"]] == ["Zona norte"]

    location = db_client.post(
        f"/api/v1/sellers/{sellers[0]['id']}/locations",
        json={
            "label": "Depósito central",
            "address_line": "Av. Siempre Viva 742",
            "city": "Rosario",
            "region": "Santa Fe",
            "country": "Argentina",
            "postal_code": "2000",
            "notes": "Retiro con cita",
            "reason": "Alta de depósito",
        },
    )
    assert location.status_code == 201, location.text
    location_body = location.json()
    assert location_body["is_active"] is True

    duplicate_location = db_client.post(
        f"/api/v1/sellers/{sellers[0]['id']}/locations",
        json={"label": "depósito central"},
    )
    assert duplicate_location.status_code == 409

    edited_location = db_client.patch(
        f"/api/v1/locations/{location_body['id']}",
        json={"city": "Funes", "is_active": False, "reason": "Mudanza"},
    )
    assert edited_location.status_code == 200, edited_location.text
    assert edited_location.json()["city"] == "Funes"
    assert edited_location.json()["is_active"] is False

    archived = db_client.post(
        f"/api/v1/sellers/{sellers[0]['id']}/archive",
        json={"reason": "Deja de operar temporalmente"},
    )
    assert archived.status_code == 200
    assert archived.json()["is_active"] is False

    assert len(db_client.get("/api/v1/sellers").json()) == 24
    assert len(db_client.get("/api/v1/sellers", params={"include_inactive": True}).json()) == 25

    blocked_location = db_client.post(
        f"/api/v1/sellers/{sellers[0]['id']}/locations", json={"label": "Nueva"}
    )
    assert blocked_location.status_code == 422

    again = db_client.post(f"/api/v1/sellers/{sellers[0]['id']}/archive", json={})
    assert again.status_code == 409

    reactivated = db_client.post(
        f"/api/v1/sellers/{sellers[0]['id']}/reactivate",
        json={"reason": "Retoma actividad"},
    )
    assert reactivated.status_code == 200
    assert reactivated.json()["is_active"] is True

    missing_groups = db_client.post(
        "/api/v1/sellers", json={"name": "Inválido", "group_ids": [99999]}
    )
    assert missing_groups.status_code == 422
    missing_sellers = db_client.post(
        "/api/v1/seller-groups", json={"name": "Sin miembros", "seller_ids": [99999]}
    )
    assert missing_sellers.status_code == 422

    changes = db_client.get(
        "/api/v1/audit/changes",
        params={"entity_type": "seller", "entity_id": sellers[0]["id"]},
    ).json()
    fields = {item["field"] for item in changes["items"]}
    assert {"name", "is_active", "group_ids"} <= fields
    assert any(
        item["reason"] == "Archivo de vendedor" or item["reason"] == "Deja de operar temporalmente"
        for item in changes["items"]
    )

    events = db_client.get(
        "/api/v1/audit/events",
        params={"entity_type": "seller", "entity_id": sellers[0]["id"]},
    ).json()
    assert {item["event_type"] for item in events["items"]} >= {
        "seller.created",
        "seller.archived",
        "seller.reactivated",
    }


def test_stock_by_variant_and_seller_with_audit_and_overview(db_client: TestClient) -> None:
    setup = _setup_variant(db_client)
    variant_id = setup["variant"]["id"]
    product_id = setup["product"]["id"]

    seller_a = db_client.post("/api/v1/sellers", json={"name": "Ana"}).json()
    seller_b = db_client.post("/api/v1/sellers", json={"name": "Bruno"}).json()

    overview_initial = db_client.get("/api/v1/overview").json()
    assert overview_initial["variants_active"] == 1
    assert overview_initial["variants_without_confirmed_stock"] == 1
    assert overview_initial["confirmed_units"] == 0

    missing_reason = db_client.put(
        "/api/v1/stock",
        json={"seller_id": seller_a["id"], "variant_id": variant_id, "quantity": 3},
    )
    assert missing_reason.status_code == 422

    blank_reason = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_a["id"],
            "variant_id": variant_id,
            "quantity": 3,
            "reason": "   ",
        },
    )
    assert blank_reason.status_code == 422

    negative = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_a["id"],
            "variant_id": variant_id,
            "quantity": -1,
            "reason": "Inválido",
        },
    )
    assert negative.status_code == 422

    created = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_a["id"],
            "variant_id": variant_id,
            "quantity": 4,
            "reason": "Conteo físico inicial",
        },
    )
    assert created.status_code == 200, created.text
    assert created.json()["quantity"] == 4
    assert created.json()["seller_name"] == "Ana"
    assert created.json()["product_name"] == "Campera"

    same_again = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_a["id"],
            "variant_id": variant_id,
            "quantity": 4,
            "reason": "Reconteo sin cambios",
        },
    )
    assert same_again.status_code == 200

    updated = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_a["id"],
            "variant_id": variant_id,
            "quantity": 2,
            "reason": "Venta registrada",
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["quantity"] == 2

    db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_b["id"],
            "variant_id": variant_id,
            "quantity": 5,
            "reason": "Stock confirmado en tienda",
        },
    )

    stock = db_client.get("/api/v1/stock").json()
    assert len(stock) == 2
    assert sum(item["quantity"] for item in stock) == 7

    only_b = db_client.get("/api/v1/stock", params={"seller_id": seller_b["id"]}).json()
    assert [item["seller_name"] for item in only_b] == ["Bruno"]

    product = db_client.get(f"/api/v1/products/{product_id}").json()
    variant = product["variants"][0]
    assert variant["total_stock"] == 7
    assert {item["seller_name"]: item["quantity"] for item in variant["stock"]} == {
        "Ana": 2,
        "Bruno": 5,
    }

    overview = db_client.get("/api/v1/overview").json()
    assert overview["variants_without_confirmed_stock"] == 0
    assert overview["stock_records"] == 2
    assert overview["confirmed_units"] == 7
    assert overview["sellers_active"] == 2

    changes = db_client.get("/api/v1/audit/changes", params={"entity_type": "seller_stock"}).json()
    # Dos altas (3 campos cada una) + cambio de cantidad; el reintento sin cambios no audita.
    assert changes["total"] == 7
    quantity_changes = [item for item in changes["items"] if item["field"] == "quantity"]
    updated_quantity = next(
        item for item in quantity_changes if item["old_value"] == 4 and item["new_value"] == 2
    )
    assert updated_quantity["reason"] == "Venta registrada"
    assert sum(1 for item in quantity_changes if item["old_value"] is None) == 2

    events = db_client.get("/api/v1/audit/events", params={"entity_type": "seller_stock"}).json()
    event_types = [item["event_type"] for item in events["items"]]
    assert event_types.count("stock.confirmed") == 2
    assert event_types.count("stock.updated") == 1

    # Al archivar al vendedor su stock deja de contar como disponibilidad confirmada.
    db_client.post(f"/api/v1/sellers/{seller_a['id']}/archive", json={})
    overview_after_archive = db_client.get("/api/v1/overview").json()
    assert overview_after_archive["confirmed_units"] == 5

    # Un vendedor archivado no puede recibir nuevos registros de stock.
    blocked = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_a["id"],
            "variant_id": variant_id,
            "quantity": 1,
            "reason": "Intento",
        },
    )
    assert blocked.status_code == 422

    # Una variante inactiva no puede recibir stock.
    db_client.patch(f"/api/v1/variants/{variant_id}", json={"is_active": False})
    blocked_variant = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_b["id"],
            "variant_id": variant_id,
            "quantity": 1,
            "reason": "Intento",
        },
    )
    assert blocked_variant.status_code == 422

    # Un producto archivado tampoco permite stock de sus variantes activas.
    db_client.patch(f"/api/v1/variants/{variant_id}", json={"is_active": True})
    db_client.post(f"/api/v1/products/{product_id}/archive", json={})
    blocked_product = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller_b["id"],
            "variant_id": variant_id,
            "quantity": 1,
            "reason": "Intento",
        },
    )
    assert blocked_product.status_code == 422


def test_stock_requires_existing_seller_and_variant(db_client: TestClient) -> None:
    setup = _setup_variant(db_client)
    seller = db_client.post("/api/v1/sellers", json={"name": "Ana"}).json()

    missing_seller = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": 99999,
            "variant_id": setup["variant"]["id"],
            "quantity": 1,
            "reason": "Prueba",
        },
    )
    assert missing_seller.status_code == 404

    missing_variant = db_client.put(
        "/api/v1/stock",
        json={
            "seller_id": seller["id"],
            "variant_id": 99999,
            "quantity": 1,
            "reason": "Prueba",
        },
    )
    assert missing_variant.status_code == 404


def test_audit_listing_pagination_and_filters(db_client: TestClient) -> None:
    category = db_client.post("/api/v1/categories", json={"name": "Categoría A"}).json()
    db_client.post("/api/v1/products", json={"category_id": category["id"], "name": "Producto A"})
    db_client.post("/api/v1/products", json={"category_id": category["id"], "name": "Producto B"})

    all_changes = db_client.get("/api/v1/audit/changes", params={"limit": 200}).json()
    assert all_changes["total"] >= 10

    page = db_client.get("/api/v1/audit/changes", params={"limit": 3, "offset": 2}).json()
    assert len(page["items"]) == 3
    assert page["total"] == all_changes["total"]
    timestamps = [item["changed_at"] for item in all_changes["items"]]
    assert timestamps == sorted(timestamps, reverse=True)

    invalid_limit = db_client.get("/api/v1/audit/changes", params={"limit": 0})
    assert invalid_limit.status_code == 422

    events = db_client.get("/api/v1/audit/events", params={"limit": 200}).json()
    assert events["total"] >= 3
    assert all(item["actor"] == "Operador de prueba" for item in events["items"])
