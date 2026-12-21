import type { DisciplineMaterial, PersonalLibraryItem } from '../../types';

/**
 * Gera um ID determinístico para a cópia pessoal vinculada à origem
 * (evita duplicações acidentais repetidas do mesmo material).
 */
export function buildPersonalLibraryItemId(
  sourceDisciplineId: string,
  sourceMaterialId: string
): string {
  const safeDisc = String(sourceDisciplineId || 'avulso').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeMat = String(sourceMaterialId || 'mat').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `lib__${safeDisc}__${safeMat}`;
}

/**
 * Verifica se o material já possui cópia pessoal na biblioteca do estudante.
 */
export function findPersonalLibraryCopy(
  items: PersonalLibraryItem[],
  sourceDisciplineId: string,
  sourceMaterialId: string
): PersonalLibraryItem | null {
  if (!sourceMaterialId) return null;
  return (
    items.find(
      (item) =>
        item.id === sourceMaterialId ||
        (item.sourceMaterialId === sourceMaterialId &&
          (!sourceDisciplineId || item.sourceDisciplineId === sourceDisciplineId))
    ) || null
  );
}

/**
 * Monta o objeto completo da cópia pessoal a partir de um material da disciplina.
 * Preserva integralmente URL, metadados e origem para independência total.
 */
export function buildPersonalLibraryCopy(params: {
  userId: string;
  disciplineId: string;
  disciplineName: string;
  material: DisciplineMaterial;
  now?: number;
  forceNewId?: boolean;
}): PersonalLibraryItem {
  const now = params.now ?? Date.now();
  const baseId = buildPersonalLibraryItemId(params.disciplineId, params.material.id);
  const id = params.forceNewId ? `${baseId}__${now}` : baseId;

  return {
    id,
    userId: params.userId,
    name: params.material.name || 'Material sem título',
    type: params.material.type || 'PDF',
    date: params.material.date || new Date(now).toLocaleDateString('pt-BR'),
    url: params.material.url || '',
    coverUrl: params.material.coverUrl,
    section: params.material.section,
    pageCount: params.material.pageCount,
    mimeType: params.material.mimeType,
    sizeBytes: params.material.sizeBytes,
    description: params.material.description,
    sourceDisciplineId: params.disciplineId,
    sourceDisciplineName: params.disciplineName || 'Disciplina',
    sourceMaterialId: params.material.id,
    duplicatedAt: now,
    updatedAt: now,
    isPersonalCopy: true,
  };
}

/**
 * Determina se o usuário precisa duplicar o arquivo para a biblioteca pessoal
 * antes de gravar marcações, notas ou desenhos pessoais.
 */
export function requiresLibraryDuplicationToAnnotate(params: {
  isPersonalCopy: boolean;
  isTeacherOrOwner?: boolean;
}): boolean {
  if (params.isPersonalCopy) return false;
  return true;
}
