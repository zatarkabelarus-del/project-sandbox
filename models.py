from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database.session import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Учётная запись пользователя платформы с ролевой моделью и кошельком токенов."""
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    canonical_email: Mapped[str] = mapped_column(String(255), index=True, default="", nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="user", nullable=False)
    token_balance: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    registration_ip: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    device_fingerprint: Mapped[Optional[str]] = mapped_column(String(128), index=True, nullable=True)
    bonus_granted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    transactions: Mapped[list["TokenTransaction"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class TokenTransaction(Base):
    """Журнал начислений и списаний внутренних токенов пользователя."""
    __tablename__ = "token_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    operation_type: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    description: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped["User"] = relationship(back_populates="transactions")


class Store(Base):
    """Подключенный интернет-магазин или площадка (CMS-независимая модель)."""
    __tablename__ = "stores"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    owner_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    platform: Mapped[str] = mapped_column(String(64), default="woocommerce", nullable=False)
    base_url: Mapped[str] = mapped_column(String(500), nullable=False)
    encrypted_credentials: Mapped[str] = mapped_column(Text, default="", nullable=False)
    settings_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    products: Mapped[list["Product"]] = relationship(back_populates="store", cascade="all, delete-orphan")


class VisualStyle(Base):
    """Паспорт визуального стиля из библиотеки стилей (JSON-паспорт + превью)."""
    __tablename__ = "visual_styles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    archetype: Mapped[str] = mapped_column(String(64), nullable=False)
    name_i18n: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    style_passport: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    preview_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class Product(Base):
    """Универсальная карточка товара, загруженная из CMS, Excel/CSV или напрямую."""
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    store_id: Mapped[Optional[int]] = mapped_column(ForeignKey("stores.id", ondelete="SET NULL"), nullable=True)
    external_id: Mapped[Optional[str]] = mapped_column(String(128), index=True, nullable=True)
    sku: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    category_name: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    attributes: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    raw_short_description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    raw_description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    embedded_blocks: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    source_images: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    reviews_summary: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    source_channel: Mapped[str] = mapped_column(String(32), default="direct_upload", nullable=False)
    packaging_status: Mapped[str] = mapped_column(String(32), default="not_packaged", index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    store: Mapped[Optional["Store"]] = relationship(back_populates="products")
    tasks: Mapped[list["GenerationTask"]] = relationship(back_populates="product", cascade="all, delete-orphan")
class PilotTemplate(Base):
    """Утвержденный пользователем Мастер-шаблон после этапа ПИЛОТ для запуска СЕРИИ."""
    __tablename__ = "pilot_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    owner_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    pilot_product_id: Mapped[Optional[int]] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"), nullable=True)
    style_code: Mapped[str] = mapped_column(String(100), nullable=False)
    approved_layout_schema: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    scene_mode: Mapped[str] = mapped_column(String(32), default="studio", nullable=False)
    enable_vision: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class GenerationTask(Base):
    """Задача конечного автомата (FSM) с чекпоинтами каждого шага и слайда."""
    __tablename__ = "generation_tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    pilot_template_id: Mapped[Optional[int]] = mapped_column(ForeignKey("pilot_templates.id", ondelete="SET NULL"), nullable=True)
    is_pilot: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="PENDING", index=True, nullable=False)
    current_step: Mapped[str] = mapped_column(String(64), default="init", nullable=False)
    retry_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    vision_brief: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    marketing_funnel: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    slides_payload: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    rich_content_html: Mapped[str] = mapped_column(Text, default="", nullable=False)
    seo_payload: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    estimated_cost_usd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    actual_cost_usd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    error_trace: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    product: Mapped["Product"] = relationship(back_populates="tasks")


class AuditLog(Base):
    """Журнал аудита операций, расхода бюджета и выгрузок в CMS."""
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    task_id: Mapped[Optional[int]] = mapped_column(Integer, index=True, nullable=True)
    event_type: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    provider_mode: Mapped[str] = mapped_column(String(32), nullable=False)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    details: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class BatchJob(Base):
    """Персистентная фоновая очередь и трекер прогресса пакетной обработки (1 000 - 10 000 SKU)."""
    __tablename__ = "batch_jobs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    pilot_template_id: Mapped[Optional[int]] = mapped_column(Integer, index=True, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="QUEUED", index=True, nullable=False)
    total_items: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    processed_items: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    succeeded_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_sku: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    cancel_requested: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    error_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)


class UserAsset(Base):
    """Пользовательские ассеты (фоны, логотипы), включая автосохранённые из Пилота."""
    __tablename__ = "user_assets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    owner_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    category: Mapped[str] = mapped_column(String(64), default="my_backgrounds", index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    asset_url: Mapped[str] = mapped_column(Text, nullable=False)
    source_pilot_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    meta_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

class BillingConfigOverride(Base):
    """Динамические настройки пакетов токенов и себестоимости, сохранённые админом поверх JSON."""
    __tablename__ = "billing_config_overrides"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    config_key: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    payload_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    updated_by_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)


class PaymentOrder(Base):
    """Заказ клиента на покупку пакета токенов через платёжный шлюз."""
    __tablename__ = "payment_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_uid: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(32), default="dev_mock", index=True, nullable=False)
    external_payment_id: Mapped[Optional[str]] = mapped_column(String(128), unique=True, index=True, nullable=True)
    package_code: Mapped[str] = mapped_column(String(64), nullable=False)
    package_name: Mapped[str] = mapped_column(String(128), default="", nullable=False)
    tokens_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    amount_usd: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(16), default="USD", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="PENDING", index=True, nullable=False)
    checkout_url: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    webhook_payload: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class ProviderWallet(Base):
    """Фактический резервный баланс средств на стороне шлюзов API ИИ-провайдеров."""
    __tablename__ = "provider_wallets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(128), default="Primary AI Gateway", nullable=False)
    balance_usd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    meta_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)


class ProviderLedgerEntry(Base):
    """Журнал пополнений и списаний резервного счёта API ИИ-провайдеров."""
    __tablename__ = "provider_ledger_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider_code: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    entry_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    amount_usd: Mapped[float] = mapped_column(Float, nullable=False)
    balance_after_usd: Mapped[float] = mapped_column(Float, nullable=False)
    note: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class SupportMessage(Base):
    """Встроенный чат поддержки между клиентом и администратором."""
    __tablename__ = "support_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    sender_role: Mapped[str] = mapped_column(String(32), default="user", nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_read_by_user: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    is_read_by_admin: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
