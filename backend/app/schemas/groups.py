"""Schemas for Groups, Companies, and Client assignment."""

import uuid
from datetime import datetime

from pydantic import Field

from app.schemas.base import AppBaseModel
from app.utils.documents import CnpjOpcional

# ── Group schemas ─────────────────────────────────────────────


class GroupCreate(AppBaseModel):
    name: str
    description: str | None = None
    notes: str | None = None


class GroupUpdate(AppBaseModel):
    name: str | None = None
    description: str | None = None
    notes: str | None = None


class GroupResponse(AppBaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    notes: str | None
    company_count: int
    created_at: datetime
    updated_at: datetime


# ── Company schemas ───────────────────────────────────────────


class CompanyCreate(AppBaseModel):
    name: str
    cnpj: CnpjOpcional = None
    phone: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    notes: str | None = None


class CompanyUpdate(AppBaseModel):
    name: str | None = None
    cnpj: CnpjOpcional = None
    phone: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    notes: str | None = None


class CompanyResponse(AppBaseModel):
    id: uuid.UUID
    group_id: uuid.UUID
    name: str
    cnpj: str | None
    phone: str | None
    address: str | None
    city: str | None
    state: str | None
    notes: str | None
    client_count: int
    note_count: int
    created_at: datetime
    updated_at: datetime


# ── Client-in-company schemas ─────────────────────────────────


class ClientInCompany(AppBaseModel):
    id: uuid.UUID
    name: str
    email: str
    phone: str | None
    client_notes: str | None
    # ECE-01. Só no detalhe da empresa: quantos equipamentos de que este
    # cliente é o responsável estão classificados NESTA empresa
    # (`equipments.company_id`), ativos ou não. É o que continua na empresa se
    # ele for desvinculado — a tela avisa antes de confirmar. `None` nas demais
    # respostas: ali ninguém contou, e zero seria uma afirmação.
    company_equipment_count: int | None = None


class AssignClientRequest(AppBaseModel):
    user_id: uuid.UUID


class EmpresaJaCadastrada(AppBaseModel):
    """Empresa já cadastrada com o MESMO CNPJ que os clientes da sugestão declararam."""

    id: uuid.UUID
    name: str
    group_id: uuid.UUID
    group_name: str


class CompanySuggestion(AppBaseModel):
    """
    Empresa candidata, montada a partir do onboarding de clientes sem vínculo.

    Traz os `clients` e não só a contagem: o admin precisa **ver quem** antes
    de confirmar um vínculo em massa, que é ação que ninguém desfaz.

    `existing_companies` lista as empresas já cadastradas com o mesmo CNPJ, em
    qualquer grupo. É o que permite à equipe vincular com um clique, sem
    adivinhar em qual grupo a empresa está — e sem criar uma duplicata no grupo
    errado. É lista, e não uma só, porque `companies.cnpj` não é único
    (DAT-06). O vínculo continua sendo decisão da equipe: o CNPJ é digitado
    pelo próprio cliente e não basta para dar acesso à empresa.

    `same_root_companies` lista as empresas com a mesma raiz de CNPJ (os 8
    primeiros dígitos) e CNPJ diferente: a possível matriz ou outra filial. É
    só uma sugestão de GRUPO para a tela deixar escolhido, nunca um vínculo —
    quem vincula é o clique da equipe (decidido em 24/12/2026).
    """

    company_name: str
    cnpj: str | None
    city: str | None
    state: str | None
    address: str | None
    client_count: int
    clients: list[ClientInCompany] = []
    existing_companies: list[EmpresaJaCadastrada] = []
    same_root_companies: list[EmpresaJaCadastrada] = []


class SolicitacoesPendentes(AppBaseModel):
    """Quantos clientes esperam a equipe decidir a empresa — o número do menu."""

    pending_clients: int


class VincularSugeridos(AppBaseModel):
    """
    Vincula a uma empresa JÁ cadastrada os clientes que declararam o CNPJ dela.

    Mesma regra do `CreateCompanyFromSuggestion`: a lista é a que a tela
    mostrou, não um critério refeito no servidor.
    """

    client_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=200)


class CreateCompanyFromSuggestion(AppBaseModel):
    """
    Cria (ou reaproveita) a empresa e vincula os clientes que o admin confirmou.

    `client_ids` é a lista **explícita** que a tela mostrou, não um critério
    que o servidor refaz: o que foi visto é o que é gravado. Refazer a consulta
    aqui abriria a janela de vincular gente que apareceu entre a tela e o
    clique.
    """

    name: str
    cnpj: CnpjOpcional = None
    phone: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    notes: str | None = None
    client_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=200)


class CompanyFromSuggestionResponse(AppBaseModel):
    """
    `company_created` diz se a empresa é nova ou foi reaproveitada.

    O status é sempre `201` porque a requisição sempre cria alguma coisa — os
    vínculos. Se a linha de `companies` era nova ou não é **dado**, não
    protocolo, e mentir `201` sobre uma empresa reaproveitada seria pior.
    """

    company: CompanyResponse
    company_created: bool
    linked_clients: list[ClientInCompany]


class GroupFromSuggestionCreate(CreateCompanyFromSuggestion):
    """
    Grupo novo, empresa e vínculo de uma vez, pela solicitação de vínculo.

    `name` continua sendo o nome da EMPRESA (o front manda a razão social da
    Receita, ou o nome do cliente como reserva). O espaço das pontas sai pelo
    `AppBaseModel`, então um nome de grupo só de espaços dá 422.
    """

    group_name: str = Field(..., min_length=1, max_length=255)
    group_description: str | None = None


class GroupFromSuggestionResponse(CompanyFromSuggestionResponse):
    """O grupo criado, além da empresa e dos clientes vinculados."""

    group: GroupResponse


class UpdateClientNotesRequest(AppBaseModel):
    client_notes: str | None = None


# ── Detail responses (with nested children) ───────────────────


class CompanyDetail(CompanyResponse):
    clients: list[ClientInCompany] = []


class GroupDetail(GroupResponse):
    companies: list[CompanyResponse] = []


# ── Consulta transversal da equipe (`/companies`) ─────────────
#
# A tela de Empresas lista as empresas de TODOS os grupos. Além do que a
# listagem por grupo já trazia, cada linha diz de que grupo é e quantos
# equipamentos têm responsável vinculado a ela — a mesma conta que
# `GET /equipments?company_id=` faz, para as duas telas nunca discordarem.


class CompanyStaffItem(CompanyResponse):
    group_name: str
    equipment_count: int


class CompanyStaffListResponse(AppBaseModel):
    items: list[CompanyStaffItem]
    total: int
    limit: int
    offset: int


class CompanyStaffDetail(CompanyDetail):
    group_name: str
    equipment_count: int


# ── Group Note schemas ────────────────────────────────────────


class GroupNoteCreate(AppBaseModel):
    content: str


class GroupNoteResponse(AppBaseModel):
    id: uuid.UUID
    group_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    content: str
    created_at: datetime


# ── Company Note schemas ──────────────────────────────────────


class CompanyNoteCreate(AppBaseModel):
    content: str


class CompanyNoteResponse(AppBaseModel):
    id: uuid.UUID
    company_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    content: str
    created_at: datetime
