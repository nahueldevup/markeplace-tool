import hashlib
from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter, PngImagePlugin
from pillow_heif import register_heif_opener

from app.core.config import Settings
from app.core.errors import ServiceUnavailableError
from app.services import images as images_service
from app.services.exiftool import ExifToolClient
from app.services.image_processing import compute_dhash, hamming_distance

register_heif_opener()


def _plain(value: object) -> object:
    from PIL.TiffImagePlugin import IFDRational

    if isinstance(value, IFDRational):
        return float(value)
    if isinstance(value, tuple):
        return [_plain(item) for item in value]
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    return value


class FakeExifTool:
    """Sustituto de ExifTool para tests sin binario: lee EXIF real vía Pillow."""

    def __init__(
        self,
        *,
        version: str | None = "13.25",
        residual: dict[str, object] | None = None,
    ) -> None:
        self.version_value = version
        self.residual = residual
        self.read_paths: list[str] = []
        self.stripped_paths: list[str] = []

    def version(self) -> str | None:
        return self.version_value

    def ensure_available(self) -> str:
        if not self.version_value:
            raise ServiceUnavailableError(
                "ExifTool no está disponible en este entorno; ejecutá el backend desde Docker "
                "para procesar imágenes"
            )
        return self.version_value

    def read_metadata(self, path: Path) -> dict[str, object]:
        posix = path.as_posix()
        self.read_paths.append(posix)
        metadata: dict[str, object] = {
            "ExifTool:ExifToolVersion": self.version_value,
            "System:FileName": path.name,
            "System:FileSize": path.stat().st_size,
            "File:FileType": "JPEG" if path.suffix.lower() in {".jpg", ".jpeg"} else "PNG",
            "File:MIMEType": (
                "image/jpeg" if path.suffix.lower() in {".jpg", ".jpeg"} else "image/png"
            ),
            "Composite:ImageSize": "1200 900",
        }
        with Image.open(path) as image:
            exif = image.getexif()
            tag_names = {
                271: "Make",
                272: "Model",
                274: "Orientation",
                305: "Software",
                306: "ModifyDate",
                315: "Artist",
            }
            for tag_id, name in tag_names.items():
                if tag_id in exif:
                    metadata[f"IFD0:{name}"] = _plain(exif[tag_id])
            if exif:
                gps = exif.get_ifd(0x8825)
                if gps:
                    metadata["GPS:GPSLatitudeRef"] = _plain(gps.get(1))
                    metadata["GPS:GPSLatitude"] = _plain(gps.get(2))
                    metadata["GPS:GPSLongitudeRef"] = _plain(gps.get(3))
                    metadata["GPS:GPSLongitude"] = _plain(gps.get(4))
            comment = image.info.get("Comment")
            if comment:
                metadata["PNG:Comment"] = comment
        if self.residual and "/processed/" in posix:
            metadata.update(self.residual)
        return metadata

    def strip_all_metadata(self, path: Path) -> None:
        self.stripped_paths.append(path.as_posix())


def install_fake_tool(
    monkeypatch: pytest.MonkeyPatch,
    *,
    version: str | None = "13.25",
    residual: dict[str, object] | None = None,
) -> FakeExifTool:
    tool = FakeExifTool(version=version, residual=residual)
    monkeypatch.setattr(images_service, "ExifToolClient", lambda binary=None: tool)
    return tool


@pytest.fixture
def fake_tool(monkeypatch: pytest.MonkeyPatch) -> FakeExifTool:
    return install_fake_tool(monkeypatch)


def make_shapes(size: tuple[int, int] = (1200, 900)) -> Image.Image:
    image = Image.new("RGB", size, (240, 240, 240))
    draw = ImageDraw.Draw(image)
    for index in range(0, size[0], 120):
        color = (30, 80, 160) if index % 240 == 0 else (220, 80, 30)
        draw.rectangle([index, 80, index + 60, size[1] - 80], fill=color)
        draw.ellipse([index + 10, 200, index + 50, 240], fill=(250, 230, 40))
    return image


def make_checker(size: tuple[int, int] = (1200, 900)) -> Image.Image:
    image = Image.new("RGB", size, (255, 255, 255))
    draw = ImageDraw.Draw(image)
    step = 75
    for y in range(0, size[1], step):
        for x in range(0, size[0], step):
            if (x // step + y // step) % 2 == 0:
                draw.rectangle([x, y, x + step - 1, y + step - 1], fill=(5, 5, 5))
    return image


def make_exif(*, orientation: int | None = None, gps: bool = False) -> Image.Exif:
    exif = Image.Exif()
    exif[271] = "TestMake"
    exif[272] = "TestModel"
    if orientation is not None:
        exif[274] = orientation
    if gps:
        gps_ifd = exif.get_ifd(0x8825)
        gps_ifd[1] = "S"
        gps_ifd[2] = (34.0, 36.0, 12.0)
        gps_ifd[3] = "W"
        gps_ifd[4] = (58.0, 22.0, 44.0)
    return exif


def encode_image(
    image: Image.Image,
    *,
    fmt: str = "JPEG",
    exif: Image.Exif | None = None,
    pnginfo: PngImagePlugin.PngInfo | None = None,
    **kwargs: object,
) -> bytes:
    buffer = BytesIO()
    save_kwargs: dict[str, object] = dict(kwargs)
    if exif is not None:
        save_kwargs["exif"] = exif.tobytes()
    if pnginfo is not None:
        save_kwargs["pnginfo"] = pnginfo
    image.save(buffer, format=fmt, **save_kwargs)
    return buffer.getvalue()


def photo_bytes(*, exif: Image.Exif | None = None, quality: int = 90) -> bytes:
    return encode_image(make_shapes(), fmt="JPEG", exif=exif, quality=quality)


def upload(
    client: TestClient,
    data: bytes,
    *,
    filename: str = "foto.jpg",
    content_type: str = "image/jpeg",
    reason: str | None = None,
):
    params = {"reason": reason} if reason else None
    return client.post(
        "/api/v1/images",
        files={"file": (filename, data, content_type)},
        params=params,
    )


def stored_files(settings: Settings) -> list[Path]:
    if not settings.storage_dir.exists():
        return []
    return [path for path in settings.storage_dir.rglob("*") if path.is_file()]


def test_upload_preserves_original_and_cleans_processed_copy_with_verifiable_report(
    db_client: TestClient,
    api_settings: Settings,
    fake_tool: FakeExifTool,
) -> None:
    data = photo_bytes(exif=make_exif(gps=True))
    response = upload(db_client, data, filename="foto producto.jpg")
    assert response.status_code == 201, response.text
    body = response.json()

    assert body["original_filename"] == "foto producto.jpg"
    assert body["original_format"] == "JPEG"
    assert body["processed_format"] == "JPEG"
    assert body["mime_type_original"] == "image/jpeg"
    assert body["mime_type_processed"] == "image/jpeg"
    assert body["original_size_bytes"] == len(data)
    assert body["processed_size_bytes"] > 0
    assert body["thumbnail_size_bytes"] > 0
    assert body["width"] == 1200
    assert body["height"] == 900
    assert body["exif_orientation"] is None
    assert body["orientation_corrected"] is False
    assert body["original_sha256"] == hashlib.sha256(data).hexdigest()
    assert body["processed_sha256"] != body["original_sha256"]
    assert len(body["perceptual_hash"]) == 16
    assert body["pipeline_version"] == "1.0"
    assert body["metadata_verified_clean"] is True
    assert body["exiftool_version"] == "13.25"
    assert body["warnings"] == []
    assert body["has_warnings"] is False
    assert body["is_active"] is True

    quality = body["quality_report"]
    assert quality["brightness_level"] == "balanced"
    assert quality["sharpness_level"] == "sharp"
    assert quality["resolution_level"] == "ok"
    assert quality["min_side"] == 900

    report = body["metadata_report"]
    assert report["exiftool_version"] == "13.25"
    assert report["cleanup_tool"] == "exiftool"
    assert report["cleanup_applied"] is True
    assert report["verified_clean"] is True
    assert report["original_immutable"] is True
    assert "IFD0:Make" in report["removed_fields"]
    assert "IFD0:Model" in report["removed_fields"]
    assert "GPS:GPSLatitude" in report["removed_fields"]
    assert "GPS:GPSLongitude" in report["removed_fields"]
    assert "IFD0:Make" in report["sensitive_fields_found"]
    assert "GPS:GPSLatitude" in report["sensitive_fields_found"]
    assert report["original_metadata"]["IFD0:Make"] == "TestMake"
    assert report["original_metadata"]["GPS:GPSLatitudeRef"] == "S"
    processed_keys = set(report["processed_metadata"])
    assert all(
        key.startswith(("ExifTool:", "System:", "File:", "Composite:", "PNG:"))
        for key in processed_keys
    )

    image_id = body["id"]
    # El original almacenado es byte a byte el archivo recibido y conserva su EXIF/GPS.
    original_response = db_client.get(f"/api/v1/images/{image_id}/file/original")
    assert original_response.status_code == 200
    assert original_response.headers["content-type"] == "image/jpeg"
    assert original_response.content == data
    original_stored = next(path for path in stored_files(api_settings) if "originals" in path.parts)
    assert hashlib.sha256(original_stored.read_bytes()).hexdigest() == body["original_sha256"]
    with Image.open(original_stored) as original_image:
        assert original_image.getexif().get(271) == "TestMake"
        assert original_image.getexif().get_ifd(0x8825).get(1) == "S"

    # La copia procesada no contiene EXIF/GPS y tiene el hash registrado.
    processed_response = db_client.get(f"/api/v1/images/{image_id}/file/processed")
    assert processed_response.status_code == 200
    assert processed_response.headers["content-type"] == "image/jpeg"
    processed_stored = next(
        path for path in stored_files(api_settings) if "processed" in path.parts
    )
    assert hashlib.sha256(processed_stored.read_bytes()).hexdigest() == body["processed_sha256"]
    assert b"TestMake" not in processed_stored.read_bytes()
    with Image.open(processed_stored) as processed_image:
        assert processed_image.format == "JPEG"
        assert len(processed_image.getexif()) == 0

    thumbnail_response = db_client.get(f"/api/v1/images/{image_id}/file/thumbnail")
    assert thumbnail_response.status_code == 200
    assert thumbnail_response.headers["content-type"] == "image/jpeg"
    with Image.open(BytesIO(thumbnail_response.content)) as thumbnail_image:
        assert max(thumbnail_image.size) <= 320
        assert len(thumbnail_image.getexif()) == 0

    # ExifTool leyó original, copia procesada y miniatura, y solo limpió copias (nunca el original).
    assert len(fake_tool.read_paths) == 3
    assert len(fake_tool.stripped_paths) == 2
    assert all("originals" not in path for path in fake_tool.stripped_paths)
    assert any("processed" in path for path in fake_tool.stripped_paths)
    assert any("thumbnails" in path for path in fake_tool.stripped_paths)

    # Auditoría: cada mutación registra cambios por campo y evento con motivo/autor.
    changes = db_client.get(
        "/api/v1/audit/changes",
        params={"entity_type": "image_asset", "entity_id": image_id},
    ).json()
    fields = {item["field"]: item for item in changes["items"]}
    assert fields["original_filename"]["new_value"] == "foto producto.jpg"
    assert fields["original_sha256"]["new_value"] == body["original_sha256"]
    assert fields["has_warnings"]["new_value"] is False
    assert fields["is_active"]["new_value"] is True
    assert fields["is_active"]["author"] == "Operador de prueba"
    assert fields["is_active"]["reason"] == "Alta de imagen en biblioteca"

    events = db_client.get(
        "/api/v1/audit/events",
        params={"entity_type": "image_asset", "entity_id": image_id},
    ).json()
    uploaded_event = next(
        event for event in events["items"] if event["event_type"] == "image_asset.uploaded"
    )
    assert uploaded_event["actor"] == "Operador de prueba"
    assert uploaded_event["payload"]["metadata_verified_clean"] is True
    assert uploaded_event["payload"]["exiftool_version"] == "13.25"
    assert uploaded_event["payload"]["warning_codes"] == []

    detail = db_client.get(f"/api/v1/images/{image_id}")
    assert detail.status_code == 200
    assert detail.json()["metadata_report"]["verified_clean"] is True


def test_orientation_is_corrected_only_in_processed_copy(
    db_client: TestClient, fake_tool: FakeExifTool
) -> None:
    data = photo_bytes(exif=make_exif(orientation=6))
    response = upload(db_client, data, filename="rotada.jpg")
    assert response.status_code == 201, response.text
    body = response.json()

    assert body["exif_orientation"] == 6
    assert body["orientation_corrected"] is True
    # El original mide 1200x900 con orientación 6; la copia se muestra en 900x1200.
    assert body["width"] == 900
    assert body["height"] == 1200
    report = body["metadata_report"]
    assert report["original_metadata"]["IFD0:Orientation"] == 6
    assert "IFD0:Orientation" in report["removed_fields"]

    image_id = body["id"]
    processed = db_client.get(f"/api/v1/images/{image_id}/file/processed")
    with Image.open(BytesIO(processed.content)) as processed_image:
        assert processed_image.size == (900, 1200)
        assert len(processed_image.getexif()) == 0
    original = db_client.get(f"/api/v1/images/{image_id}/file/original")
    with Image.open(BytesIO(original.content)) as original_image:
        assert original_image.size == (1200, 900)
        assert original_image.getexif().get(274) == 6


def test_png_with_alpha_keeps_png_processed_copy_clean(
    db_client: TestClient, fake_tool: FakeExifTool
) -> None:
    rgba = Image.new("RGBA", (1200, 900), (40, 120, 200, 128))
    draw = ImageDraw.Draw(rgba)
    draw.rectangle([100, 100, 500, 500], fill=(220, 60, 30, 255))
    info = PngImagePlugin.PngInfo()
    info.add_text("Comment", "nota privada")
    data = encode_image(rgba, fmt="PNG", pnginfo=info)

    response = upload(db_client, data, filename="logo.png", content_type="image/png")
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["original_format"] == "PNG"
    assert body["processed_format"] == "PNG"
    assert body["mime_type_original"] == "image/png"
    assert body["mime_type_processed"] == "image/png"
    assert body["metadata_verified_clean"] is True
    report = body["metadata_report"]
    assert "PNG:Comment" in report["removed_fields"]
    assert "nota privada" not in str(report["processed_metadata"])

    image_id = body["id"]
    processed = db_client.get(f"/api/v1/images/{image_id}/file/processed")
    assert processed.headers["content-type"] == "image/png"
    with Image.open(BytesIO(processed.content)) as processed_image:
        assert processed_image.format == "PNG"
        assert "A" in processed_image.getbands()
        assert processed_image.info.get("Comment") is None
    thumbnail = db_client.get(f"/api/v1/images/{image_id}/file/thumbnail")
    with Image.open(BytesIO(thumbnail.content)) as thumb_image:
        assert thumb_image.format == "PNG"
        assert max(thumb_image.size) <= 320


def test_heic_input_is_converted_to_clean_jpeg_copy(
    db_client: TestClient, fake_tool: FakeExifTool
) -> None:
    data = encode_image(make_shapes(), fmt="HEIF", quality=80)
    response = upload(db_client, data, filename="iphone.heic", content_type="image/heic")
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["original_format"] == "HEIF"
    assert body["processed_format"] == "JPEG"
    assert body["mime_type_original"] == "image/heic"
    assert body["mime_type_processed"] == "image/jpeg"
    assert body["width"] == 1200
    assert body["height"] == 900
    assert body["metadata_verified_clean"] is True

    image_id = body["id"]
    original = db_client.get(f"/api/v1/images/{image_id}/file/original")
    assert original.content == data
    processed = db_client.get(f"/api/v1/images/{image_id}/file/processed")
    with Image.open(BytesIO(processed.content)) as processed_image:
        assert processed_image.format == "JPEG"
        assert len(processed_image.getexif()) == 0


def test_quality_warnings_for_resolution_sharpness_and_brightness(
    db_client: TestClient, fake_tool: FakeExifTool
) -> None:
    cases = [
        (
            "chica.jpg",
            encode_image(make_shapes((400, 300)), fmt="JPEG", quality=90),
            "low_resolution",
        ),
        (
            "borrosa.jpg",
            encode_image(make_shapes().filter(ImageFilter.GaussianBlur(8)), fmt="JPEG", quality=90),
            "low_sharpness",
        ),
        (
            "oscura.jpg",
            encode_image(Image.new("RGB", (1200, 900), (15, 15, 15)), fmt="JPEG", quality=90),
            "dark_image",
        ),
        (
            "sobreexpuesta.jpg",
            encode_image(Image.new("RGB", (1200, 900), (252, 252, 252)), fmt="JPEG", quality=90),
            "overexposed_image",
        ),
    ]
    for filename, data, expected_code in cases:
        response = upload(db_client, data, filename=filename)
        assert response.status_code == 201, response.text
        body = response.json()
        assert body["has_warnings"] is True
        quality_codes = {
            warning["code"] for warning in body["warnings"] if warning["category"] == "quality"
        }
        assert expected_code in quality_codes, (filename, body["warnings"])

    low_res = upload(db_client, cases[0][1], filename="otra-chica.jpg").json()
    assert low_res["quality_report"]["resolution_level"] == "low"
    blurry = upload(db_client, cases[1][1], filename="otra-borrosa.jpg").json()
    assert blurry["quality_report"]["sharpness_level"] == "blurry"
    dark = upload(db_client, cases[2][1], filename="otra-oscura.jpg").json()
    assert dark["quality_report"]["brightness_level"] == "dark"
    bright = upload(db_client, cases[3][1], filename="otra-brillante.jpg").json()
    assert bright["quality_report"]["brightness_level"] == "bright"


def test_duplicate_and_similarity_warnings_are_independent_from_metadata_cleanup(
    db_client: TestClient, fake_tool: FakeExifTool
) -> None:
    with_metadata = photo_bytes(exif=make_exif(gps=True), quality=90)
    first = upload(db_client, with_metadata, filename="original.jpg")
    assert first.status_code == 201, first.text
    first_body = first.json()
    assert first_body["warnings"] == []
    assert first_body["has_warnings"] is False
    first_id = first_body["id"]

    # Mismo archivo byte a byte: duplicado exacto.
    second = upload(db_client, with_metadata, filename="copia.jpg").json()
    duplicate_warnings = [
        warning for warning in second["warnings"] if warning["category"] == "duplicate"
    ]
    assert [warning["code"] for warning in duplicate_warnings] == ["exact_duplicate"]
    assert duplicate_warnings[0]["related_image_id"] == first_id
    assert second["has_warnings"] is True

    # Distinto archivo (otra compresión JPEG) pero mismas formas: similitud visual.
    reencoded = upload(db_client, photo_bytes(quality=70), filename="recomprimida.jpg").json()
    similar_warnings = [
        warning for warning in reencoded["warnings"] if warning["code"] == "visual_similarity"
    ]
    related_ids = {warning["related_image_id"] for warning in similar_warnings}
    assert first_id in related_ids
    assert second["id"] in related_ids
    assert all(warning["distance"] == 0 for warning in similar_warnings)

    # La misma imagen con metadatos ya eliminados no elude la detección.
    clean_bytes = photo_bytes(quality=95)
    clean = upload(db_client, clean_bytes, filename="limpia.jpg").json()
    assert clean["metadata_verified_clean"] is True
    assert clean["metadata_report"]["sensitive_fields_found"] == []
    clean_similar = [
        warning for warning in clean["warnings"] if warning["code"] == "visual_similarity"
    ]
    assert any(warning["related_image_id"] == first_id for warning in clean_similar)
    # El hash perceptual de la copia procesada y del original es equivalente por píxeles.
    with Image.open(
        BytesIO(db_client.get(f"/api/v1/images/{clean['id']}/file/processed").content)
    ) as processed:
        assert hamming_distance(compute_dhash(processed), clean["perceptual_hash"]) <= 2

    # Imagen realmente distinta: sin advertencias de duplicado ni de calidad.
    unrelated_data = encode_image(make_checker(), fmt="JPEG", quality=90)
    unrelated = upload(db_client, unrelated_data, filename="distinta.jpg").json()
    assert unrelated["warnings"] == []
    assert unrelated["has_warnings"] is False


def test_upload_rejects_invalid_empty_oversized_and_sanitizes_filename(
    db_client: TestClient,
    api_settings: Settings,
    fake_tool: FakeExifTool,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    invalid = upload(db_client, b"esto no es una imagen", filename="nota.jpg")
    assert invalid.status_code == 422
    assert invalid.json()["code"] == "validation_error"
    assert "no es una imagen" in invalid.json()["detail"]

    empty = upload(db_client, b"", filename="vacia.jpg")
    assert empty.status_code == 422
    assert "vacío" in empty.json()["detail"]

    monkeypatch.setattr(api_settings, "image_max_upload_mb", 1)
    oversized = upload(db_client, b"x" * (1024 * 1024 + 1), filename="grande.jpg")
    assert oversized.status_code == 422
    assert "tamaño máximo" in oversized.json()["detail"]

    assert db_client.get("/api/v1/images").json() == []
    assert stored_files(api_settings) == []

    sanitized = upload(db_client, photo_bytes(), filename="../../evil\\foto.jpg")
    assert sanitized.status_code == 201, sanitized.text
    assert sanitized.json()["original_filename"] == "foto.jpg"


def test_upload_without_exiftool_returns_503_and_writes_nothing(
    db_client: TestClient,
    api_settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    install_fake_tool(monkeypatch, version=None)
    response = upload(db_client, photo_bytes(), filename="sin-tool.jpg")
    assert response.status_code == 503
    assert response.json()["code"] == "service_unavailable"
    assert stored_files(api_settings) == []
    assert db_client.get("/api/v1/images").json() == []

    absent = ExifToolClient(binary="/ruta/inexistente/exiftool")
    assert absent.version() is None
    with pytest.raises(ServiceUnavailableError):
        absent.ensure_available()


def test_failed_cleanup_verification_removes_files_and_does_not_persist(
    db_client: TestClient,
    api_settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    install_fake_tool(monkeypatch, residual={"IFD0:Artist": "Metadato residual"})
    response = upload(db_client, photo_bytes(), filename="residual.jpg")
    assert response.status_code == 422
    assert "verificar la eliminación de metadatos" in response.json()["detail"]
    assert stored_files(api_settings) == []
    assert db_client.get("/api/v1/images").json() == []


def test_archive_reactivate_list_filters_and_errors(
    db_client: TestClient, fake_tool: FakeExifTool
) -> None:
    clean = upload(db_client, photo_bytes(), filename="limpia.jpg").json()
    low_res = upload(
        db_client,
        encode_image(make_shapes((400, 300)), fmt="JPEG", quality=90),
        filename="chica.jpg",
    ).json()
    assert low_res["has_warnings"] is True

    overview = db_client.get("/api/v1/overview").json()
    assert overview["images_total"] == 2
    assert overview["images_active"] == 2
    assert overview["images_with_warnings"] == 1

    listing = db_client.get("/api/v1/images").json()
    assert {item["id"] for item in listing} == {clean["id"], low_res["id"]}
    only_warnings = db_client.get("/api/v1/images", params={"only_warnings": True}).json()
    assert [item["id"] for item in only_warnings] == [low_res["id"]]

    archive = db_client.post(
        f"/api/v1/images/{clean['id']}/archive",
        json={"reason": "Reemplazada por nueva versión"},
    )
    assert archive.status_code == 200, archive.text
    assert archive.json()["is_active"] is False

    changes = db_client.get(
        "/api/v1/audit/changes",
        params={"entity_type": "image_asset", "entity_id": clean["id"]},
    ).json()
    archive_change = next(
        item
        for item in changes["items"]
        if item["field"] == "is_active" and item["new_value"] is False
    )
    assert archive_change["old_value"] is True
    assert archive_change["author"] == "Operador de prueba"
    assert archive_change["reason"] == "Reemplazada por nueva versión"

    events = db_client.get(
        "/api/v1/audit/events",
        params={"entity_type": "image_asset", "entity_id": clean["id"]},
    ).json()
    archived_event = next(
        event for event in events["items"] if event["event_type"] == "image_asset.archived"
    )
    assert archived_event["payload"]["original_filename"] == "limpia.jpg"

    active_ids = {item["id"] for item in db_client.get("/api/v1/images").json()}
    assert active_ids == {low_res["id"]}
    overview_after_archive = db_client.get("/api/v1/overview").json()
    assert overview_after_archive["images_total"] == 2
    assert overview_after_archive["images_active"] == 1
    all_ids = {
        item["id"]
        for item in db_client.get("/api/v1/images", params={"include_inactive": True}).json()
    }
    assert all_ids == {clean["id"], low_res["id"]}

    conflict = db_client.post(f"/api/v1/images/{clean['id']}/archive", json={})
    assert conflict.status_code == 409

    reactivated = db_client.post(f"/api/v1/images/{clean['id']}/reactivate", json={})
    assert reactivated.status_code == 200, reactivated.text
    assert reactivated.json()["is_active"] is True
    events = db_client.get(
        "/api/v1/audit/events",
        params={"entity_type": "image_asset", "entity_id": clean["id"]},
    ).json()
    reactivated_event = next(
        event for event in events["items"] if event["event_type"] == "image_asset.reactivated"
    )
    assert reactivated_event["payload"]["image_id"] == clean["id"]
    changes = db_client.get(
        "/api/v1/audit/changes",
        params={"entity_type": "image_asset", "entity_id": clean["id"]},
    ).json()
    reactivate_change = next(
        item
        for item in changes["items"]
        if item["field"] == "is_active" and item["new_value"] is True
    )
    assert reactivate_change["reason"] == "Reactivación de imagen"

    missing = db_client.get("/api/v1/images/9999")
    assert missing.status_code == 404
    assert db_client.get("/api/v1/images/9999/file/original").status_code == 404
    assert db_client.post("/api/v1/images/9999/archive", json={}).status_code == 404
    assert (
        db_client.get(f"/api/v1/images/{clean['id']}/file/original?kind=invalido").status_code
        == 200
    )
    unknown_kind = db_client.get(f"/api/v1/images/{clean['id']}/file/desconocido")
    assert unknown_kind.status_code == 422


def test_missing_stored_file_returns_404(db_client: TestClient, fake_tool: FakeExifTool) -> None:
    body = upload(db_client, photo_bytes(), filename="huerfana.jpg").json()
    processed = next(path for path in fake_tool.read_paths if "/processed/" in path)
    Path(processed).unlink()
    response = db_client.get(f"/api/v1/images/{body['id']}/file/processed")
    assert response.status_code == 404
