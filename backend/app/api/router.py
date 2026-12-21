from fastapi import APIRouter

from app.api.routes import audit, catalog, commercial, health, images, publications

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(catalog.router)
api_router.include_router(commercial.router)
api_router.include_router(images.router)
api_router.include_router(publications.router)
api_router.include_router(audit.router)
