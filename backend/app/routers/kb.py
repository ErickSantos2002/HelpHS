"""
Base de Conhecimento — CRUD de artigos.

Endpoints:
  GET    /kb/articles              — lista/busca (todos autenticados)
  POST   /kb/articles              — criar (admin/technician)
  GET    /kb/articles/{id}         — ver artigo (todos autenticados, incrementa view_count)
  PATCH  /kb/articles/{id}         — editar (admin/technician)
  DELETE /kb/articles/{id}         — arquivar (admin)
  POST   /kb/articles/{id}/feedback — helpful/not_helpful (todos autenticados)
  GET    /kb/articles/{id}/comments — listar comentários (todos autenticados)
  POST   /kb/articles/{id}/comments — comentar (todos autenticados)
  DELETE /kb/comments/{id}         — excluir (admin/technician qualquer um; cliente só o próprio)
"""

import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import authorize, get_current_user
from app.models.models import (
    KBArticle,
    KBArticleStatus,
    KBComment,
    LibraryFile,
    Product,
    Ticket,
    User,
    UserRole,
    kb_article_products,
)
from app.schemas.kb import (
    KBArticleCreate,
    KBArticleListResponse,
    KBArticleManual,
    KBArticleProduct,
    KBArticleResponse,
    KBArticleUpdate,
    KBCommentCreate,
    KBCommentListResponse,
    KBCommentResponse,
    KBFeedbackPayload,
)
from app.utils.categoria import DESCRICAO_DO_FILTRO, CategoriaDoFiltro
from app.utils.library_access import e_staff, visivel_para_cliente
from app.utils.slug import slug_unico, slugifica

router = APIRouter(tags=["Knowledge Base"])

# O que toda resposta de artigo precisa já carregado. Num lugar só: esquecer
# um destes num endpoint é `MissingGreenlet` no primeiro acesso.
_CARGA = (
    selectinload(KBArticle.author),
    selectinload(KBArticle.products),
    selectinload(KBArticle.manual),
)


# ── Helpers ───────────────────────────────────────────────────


def _manual_visivel(article: KBArticle, actor: User) -> KBArticleManual | None:
    """
    O manual do artigo, se quem pede pode abri-lo.

    Para o cliente, arquivo que um admin fechou DEPOIS de ligar ao artigo some
    do artigo — o download já o recusaria com 404, e um botão que sempre falha
    é pior do que nenhum. A equipe continua vendo, para trocar ou reabrir.
    """
    arquivo = article.manual
    if arquivo is None or not (e_staff(actor) or visivel_para_cliente(arquivo)):
        return None
    return KBArticleManual(
        id=arquivo.id,
        title=arquivo.title,
        original_name=arquivo.original_name,
        mime_type=arquivo.mime_type,
        size_bytes=arquivo.size_bytes,
    )


async def _confere_manual(library_file_id: uuid.UUID, db: AsyncSession) -> None:
    """
    Só entra no artigo arquivo da Biblioteca aberto para o cliente.

    Artigo publicado é lido por cliente: ligar um arquivo interno criaria um
    botão que, para ele, sempre falha. 422 e explicação, porque quem liga é
    técnico ou admin e precisa saber o que fazer.
    """
    arquivo = await db.get(LibraryFile, library_file_id)
    if arquivo is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="O arquivo escolhido não existe mais na Biblioteca.",
        )
    if not visivel_para_cliente(arquivo):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                "Este arquivo da Biblioteca é de uso interno. Para colocá-lo num artigo, "
                "um administrador precisa abri-lo para o cliente na Biblioteca."
            ),
        )


def _to_response(article: KBArticle, actor: User) -> KBArticleResponse:
    return KBArticleResponse(
        id=article.id,
        title=article.title,
        content=article.content,
        slug=article.slug,
        category=article.category,
        tags=article.tags or [],
        status=article.status,
        helo_pode_ler=article.helo_pode_ler,
        author_id=article.author_id,
        author_name=article.author.name if article.author else "",
        view_count=article.view_count,
        helpful=article.helpful,
        not_helpful=article.not_helpful,
        created_at=article.created_at,
        updated_at=article.updated_at,
        products=[KBArticleProduct(id=p.id, name=p.name) for p in (article.products or [])],
        manual=_manual_visivel(article, actor),
    )


async def _ticket_product_ids(ticket: Ticket, db: AsyncSession) -> list[uuid.UUID]:
    """
    Produtos do chamado: o campo Produto e os produtos dos equipamentos.

    Um chamado com aparelhos de produtos diferentes deve sugerir artigos de
    todos eles — filtrar por um só esconderia o artigo do segundo produto.
    """
    ids: list[uuid.UUID] = []
    if ticket.product_id:
        ids.append(ticket.product_id)
    for equipamento in ticket.equipments:
        if equipamento.product_id:
            ids.append(equipamento.product_id)
    return list(dict.fromkeys(ids))


async def _set_article_products(
    article: KBArticle, product_ids: list[uuid.UUID], db: AsyncSession
) -> None:
    """
    Vincula os produtos ao artigo. Lista vazia = vale para todos os produtos.

    E vale também para a Helô: desde 10/09/2026 artigo publicado sem produto
    alimenta as respostas dela em chamado de QUALQUER aparelho. Aqui a lista
    vazia é escolha de quem escreveu, e por isso é permitida.

    A importação dos manuais por aparelho (feita pela API, um artigo por
    aparelho) faz o contrário, e de propósito: lá quem cria o artigo é máquina, e vínculo
    ausente é erro fatal — ninguém escolheu nada, e o passo a passo do Phoebus
    viraria universal por um casamento frustrado. Duas regras, dois lugares.
    Quem unificar as duas achando que achou inconsistência reabre esse caminho.
    """
    if not product_ids:
        article.products = []
        return

    unique_ids = list(dict.fromkeys(product_ids))
    rows = await db.execute(select(Product).where(Product.id.in_(unique_ids)))
    found = list(rows.scalars().all())
    if len(found) != len(unique_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Um ou mais produtos selecionados não existem mais.",
        )
    article.products = found


# Uma frase só para as duas recusas — "não existe" e "não é para você". Se
# fossem diferentes, a própria mensagem diria ao cliente que o rascunho existe,
# que é justamente o que a guarda veio fechar. Há teste de paridade.
_ARTIGO_NAO_ENCONTRADO = "Artigo não encontrado. Ele pode ter sido excluído ou arquivado."


async def _get_article_or_404(article_id: uuid.UUID, db: AsyncSession, actor: User) -> KBArticle:
    """
    Carrega o artigo, recusando como inexistente o que o ator não pode ver.

    O `actor` é obrigatório de propósito. A checagem existia só no GET do
    artigo, e os três vizinhos — dar feedback, ler comentários e comentar — não
    a repetiam: com o UUID de um rascunho na mão, o cliente confirmava que ele
    existe, lia a discussão interna da equipe e ainda comentava nele.

    Exigir o ator no próprio fetch é mais forte do que um segundo helper de
    checagem: não sobra caminho para carregar um artigo sem passar por aqui, e
    quem escrever o próximo endpoint não tem como esquecer a linha.

    Ao contrário do `ensure_ticket_visible`, este helper CONHECE o papel — lá a
    regra é "é seu?" e a exceção de staff é decisão do call site; aqui o papel
    é a regra inteira: rascunho e arquivado existem para quem escreve e revisa.

    Raises:
        HTTPException: 404 se o artigo não existe **ou** se o ator não é da
            equipe e ele ainda não foi publicado.
    """
    result = await db.execute(select(KBArticle).options(*_CARGA).where(KBArticle.id == article_id))
    article = result.scalar_one_or_none()
    if article is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=_ARTIGO_NAO_ENCONTRADO,
        )

    is_staff = actor.role in (UserRole.admin, UserRole.technician)
    if not is_staff and article.status != KBArticleStatus.published:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=_ARTIGO_NAO_ENCONTRADO,
        )

    return article


# ── Endpoints ─────────────────────────────────────────────────


@router.get("/kb/articles/suggestions", response_model=KBArticleListResponse)
async def suggest_articles_for_ticket(
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
    ticket_id: uuid.UUID = Query(...),
    limit: int = Query(default=5, ge=1, le=20),
) -> KBArticleListResponse:
    """
    Artigos publicados relevantes para o ticket, do mais específico ao mais amplo.

    O artigo entra por produto OU por categoria — basta um dos dois casar:
      1. produto do ticket + mesma categoria
      2. produto do ticket, em qualquer categoria
      3. mesma categoria, em qualquer produto (inclui os que valem para todos)
      4. palavra-chave do título (rede de segurança)

    Os produtos vêm do campo Produto do ticket e dos equipamentos vinculados —
    um chamado com aparelhos de produtos diferentes recebe artigos de todos.
    """
    ticket_result = await db.execute(select(Ticket).where(Ticket.id == ticket_id))
    ticket = ticket_result.scalar_one_or_none()
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket não encontrado. Ele pode ter sido excluído.",
        )

    # Cliente só recebe sugestões do próprio chamado
    if actor.role == UserRole.client and ticket.creator_id != actor.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para acessar este ticket.",
        )

    product_ids = await _ticket_product_ids(ticket, db)

    words = [w for w in ticket.title.lower().split() if len(w) > 3]
    category_val = (
        ticket.category.value if hasattr(ticket.category, "value") else str(ticket.category)
    )

    base = select(KBArticle).options(*_CARGA).where(KBArticle.status == KBArticleStatus.published)

    keyword_filter = None
    if words:
        keyword_filter = or_(*[KBArticle.title.ilike(f"%{w}%") for w in words[:5]])

    same_category = KBArticle.category == category_val
    same_product = (
        KBArticle.id.in_(
            select(kb_article_products.c.article_id).where(
                kb_article_products.c.product_id.in_(product_ids)
            )
        )
        if product_ids
        else None
    )

    # Camadas em ordem de relevância; cada uma completa o que faltar
    layers = []
    if same_product is not None:
        layers.append(and_(same_product, same_category))
        layers.append(same_product)
    layers.append(same_category)
    if keyword_filter is not None:
        layers.append(keyword_filter)

    results: list[KBArticle] = []
    seen_ids: set[uuid.UUID] = set()

    for condition in layers:
        needed = limit - len(results)
        if needed <= 0:
            break
        query = base.where(condition)
        if seen_ids:
            query = query.where(KBArticle.id.notin_(seen_ids))
        rows = await db.execute(query.limit(needed))
        found = list(rows.scalars().all())
        results.extend(found)
        seen_ids.update(a.id for a in found)

    return KBArticleListResponse(
        items=[_to_response(a, actor) for a in results],
        total=len(results),
        limit=limit,
        offset=0,
    )


@router.get("/kb/articles", response_model=KBArticleListResponse)
async def list_articles(
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None, max_length=100),
    # Validada antes da consulta: valor fora do enum era 500 no PostgreSQL (INC-01).
    # Precisa ser `Annotated[..., Query()] = None`: com `= Query(default=None)` o
    # FastAPI ignora o AfterValidator do tipo, e o filtro passava cru.
    category: Annotated[CategoriaDoFiltro, Query(description=DESCRICAO_DO_FILTRO)] = None,
    product_id: uuid.UUID | None = Query(default=None),
    status_filter: KBArticleStatus | None = Query(default=None, alias="status"),
) -> KBArticleListResponse:
    is_staff = actor.role in (UserRole.admin, UserRole.technician)

    base = select(KBArticle).options(*_CARGA)

    # Clients can only see published articles
    if not is_staff:
        base = base.where(KBArticle.status == KBArticleStatus.published)
    elif status_filter is not None:
        base = base.where(KBArticle.status == status_filter)

    if category:
        base = base.where(KBArticle.category == category)

    if product_id:
        # Artigos do produto + os que valem para todos (sem produto vinculado)
        base = base.where(
            or_(
                KBArticle.id.in_(
                    select(kb_article_products.c.article_id).where(
                        kb_article_products.c.product_id == product_id
                    )
                ),
                ~KBArticle.id.in_(select(kb_article_products.c.article_id)),
            )
        )

    if search:
        term = f"%{search}%"
        base = base.where(or_(KBArticle.title.ilike(term), KBArticle.content.ilike(term)))

    base = base.order_by(KBArticle.updated_at.desc())

    total = (await db.execute(select(func.count()).select_from(base.subquery()))).scalar_one()
    rows = await db.execute(base.offset(offset).limit(limit))
    articles = rows.scalars().all()

    return KBArticleListResponse(
        items=[_to_response(a, actor) for a in articles],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("/kb/articles", response_model=KBArticleResponse, status_code=status.HTTP_201_CREATED)
async def create_article(
    body: KBArticleCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(authorize(UserRole.admin, UserRole.technician))],
) -> KBArticleResponse:
    if body.library_file_id is not None:
        await _confere_manual(body.library_file_id, db)
    slug = await slug_unico(slugifica(body.title), db)
    now = datetime.now(UTC)

    article = KBArticle(
        id=uuid.uuid4(),
        title=body.title,
        content=body.content,
        slug=slug,
        category=body.category,
        tags=list(dict.fromkeys(body.tags)),
        status=body.status,
        helo_pode_ler=body.helo_pode_ler,
        library_file_id=body.library_file_id,
        author_id=actor.id,
        view_count=0,
        helpful=0,
        not_helpful=0,
        created_at=now,
        updated_at=now,
        # A coleção nasce CARREGADA (vazia). Sem isto, a consulta de produtos
        # do `_set_article_products` dá autoflush, o artigo vira persistente com
        # a coleção não carregada, e a atribuição tenta carregá-la de forma
        # síncrona: `MissingGreenlet`, 500 em todo artigo criado com produto.
        products=[],
    )
    db.add(article)
    await _set_article_products(article, body.product_ids, db)
    await db.commit()

    result = await db.execute(select(KBArticle).options(*_CARGA).where(KBArticle.id == article.id))
    article = result.scalar_one()
    return _to_response(article, actor)


@router.get("/kb/articles/{article_id}", response_model=KBArticleResponse)
async def get_article(
    article_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
) -> KBArticleResponse:
    await _get_article_or_404(article_id, db, actor)

    await db.execute(
        update(KBArticle)
        .where(KBArticle.id == article_id)
        .values(view_count=KBArticle.view_count + 1)
    )
    await db.commit()

    # Reload after commit — session expires all objects on commit, and accessing
    # expired attributes in async context raises MissingGreenlet.
    result = await db.execute(select(KBArticle).options(*_CARGA).where(KBArticle.id == article_id))
    return _to_response(result.scalar_one(), actor)


@router.patch("/kb/articles/{article_id}", response_model=KBArticleResponse)
async def update_article(
    article_id: uuid.UUID,
    body: KBArticleUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(authorize(UserRole.admin, UserRole.technician))],
) -> KBArticleResponse:
    article = await _get_article_or_404(article_id, db, actor)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("library_file_id") is not None:
        await _confere_manual(changes["library_file_id"], db)

    if "title" in changes:
        new_slug = await slug_unico(slugifica(changes["title"]), db, exclude_id=article_id)
        article.slug = new_slug

    # product_ids não é coluna: vira vínculo na tabela de ligação
    product_ids = changes.pop("product_ids", None)
    if product_ids is not None:
        await _set_article_products(article, product_ids, db)

    for field, value in changes.items():
        if field == "tags" and isinstance(value, list):
            value = list(dict.fromkeys(value))
        setattr(article, field, value)

    article.updated_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(article)

    result = await db.execute(select(KBArticle).options(*_CARGA).where(KBArticle.id == article_id))
    article = result.scalar_one()
    return _to_response(article, actor)


@router.delete("/kb/articles/{article_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_article(
    article_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(authorize(UserRole.admin))],
) -> None:
    article = await _get_article_or_404(article_id, db, actor)
    article.status = KBArticleStatus.archived
    article.updated_at = datetime.now(UTC)
    await db.commit()


def _to_comment_response(
    comment: KBComment, replies: list[KBComment] | None = None
) -> KBCommentResponse:
    return KBCommentResponse(
        id=comment.id,
        article_id=comment.article_id,
        author_id=comment.author_id,
        author_name=comment.author.name if comment.author else "Usuário removido",
        author_role=comment.author.role.value if comment.author else "",
        content=comment.content,
        parent_id=comment.parent_id,
        created_at=comment.created_at,
        updated_at=comment.updated_at,
        replies=[_to_comment_response(r) for r in (replies or [])],
    )


@router.post("/kb/articles/{article_id}/feedback", status_code=status.HTTP_204_NO_CONTENT)
async def article_feedback(
    article_id: uuid.UUID,
    body: KBFeedbackPayload,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
) -> None:
    await _get_article_or_404(article_id, db, actor)

    if body.helpful:
        await db.execute(
            update(KBArticle)
            .where(KBArticle.id == article_id)
            .values(helpful=KBArticle.helpful + 1)
        )
    else:
        await db.execute(
            update(KBArticle)
            .where(KBArticle.id == article_id)
            .values(not_helpful=KBArticle.not_helpful + 1)
        )
    await db.commit()


# ── Comments ──────────────────────────────────────────────────


@router.get("/kb/articles/{article_id}/comments", response_model=KBCommentListResponse)
async def list_comments(
    article_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
) -> KBCommentListResponse:
    """Return all top-level comments (with nested replies) for an article."""
    await _get_article_or_404(article_id, db, actor)

    rows = await db.execute(
        select(KBComment)
        .options(selectinload(KBComment.author))
        .where(KBComment.article_id == article_id)
        .order_by(KBComment.created_at.desc())
    )
    all_comments = list(rows.scalars().all())

    replies_map: dict[uuid.UUID, list[KBComment]] = {}
    top_level: list[KBComment] = []
    for c in all_comments:
        if c.parent_id is not None:
            replies_map.setdefault(c.parent_id, []).append(c)
        else:
            top_level.append(c)

    return KBCommentListResponse(
        items=[_to_comment_response(c, replies_map.get(c.id, [])) for c in top_level],
        total=len(top_level),
    )


@router.post(
    "/kb/articles/{article_id}/comments",
    response_model=KBCommentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_comment(
    article_id: uuid.UUID,
    body: KBCommentCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
) -> KBCommentResponse:
    """Create a comment or reply on an article."""
    await _get_article_or_404(article_id, db, actor)

    if body.parent_id is not None:
        parent_result = await db.execute(
            select(KBComment).where(
                KBComment.id == body.parent_id, KBComment.article_id == article_id
            )
        )
        if parent_result.scalar_one_or_none() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="O comentário que você está respondendo não existe mais.",
            )
        # Only allow 1 level of nesting — replies cannot be replied to
        parent_check = await db.execute(select(KBComment).where(KBComment.id == body.parent_id))
        parent = parent_check.scalar_one()
        if parent.parent_id is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Não é possível responder a uma resposta. Comente na mensagem original.",
            )

    now = datetime.now(UTC)
    comment = KBComment(
        id=uuid.uuid4(),
        article_id=article_id,
        author_id=actor.id,
        content=body.content.strip(),
        parent_id=body.parent_id,
        created_at=now,
        updated_at=now,
    )
    db.add(comment)
    await db.commit()

    result = await db.execute(
        select(KBComment).options(selectinload(KBComment.author)).where(KBComment.id == comment.id)
    )
    comment = result.scalar_one()
    return _to_comment_response(comment, replies=[])


@router.delete("/kb/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
    comment_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_user)],
) -> None:
    """Delete a comment.

    Admin and technician moderam a base de conhecimento e podem excluir o
    comentário de qualquer autor. Cliente só exclui os próprios.
    """
    result = await db.execute(select(KBComment).where(KBComment.id == comment_id))
    comment = result.scalar_one_or_none()
    if comment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comentário não encontrado. Ele pode já ter sido excluído.",
        )

    can_moderate = actor.role in (UserRole.admin, UserRole.technician)
    is_own = comment.author_id == actor.id
    if not can_moderate and not is_own:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você só pode excluir os seus próprios comentários.",
        )

    await db.delete(comment)
    await db.commit()
