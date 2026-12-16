import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  AcademicCatalogConfig,
  DEFAULT_ACADEMIC_CATALOG,
  normalizeAcademicCatalog,
} from './academic-catalog.utils';

const CATALOG_DOC_REF = () => doc(db, 'systemConfig', 'academicCatalog');

export class AcademicCatalogService {
  static async getCatalog(): Promise<AcademicCatalogConfig> {
    try {
      const snap = await getDoc(CATALOG_DOC_REF());
      if (snap.exists()) {
        return normalizeAcademicCatalog(snap.data() as Partial<AcademicCatalogConfig>);
      }
      return DEFAULT_ACADEMIC_CATALOG;
    } catch {
      return DEFAULT_ACADEMIC_CATALOG;
    }
  }

  static subscribeCatalog(callback: (catalog: AcademicCatalogConfig) => void): () => void {
    return onSnapshot(
      CATALOG_DOC_REF(),
      (snap) => {
        if (snap.exists()) {
          callback(normalizeAcademicCatalog(snap.data() as Partial<AcademicCatalogConfig>));
        } else {
          callback(DEFAULT_ACADEMIC_CATALOG);
        }
      },
      () => {
        callback(DEFAULT_ACADEMIC_CATALOG);
      }
    );
  }

  static async saveCatalog(catalog: AcademicCatalogConfig, updatedBy?: string): Promise<void> {
    const normalized = normalizeAcademicCatalog(catalog);
    await setDoc(
      CATALOG_DOC_REF(),
      {
        universities: normalized.universities,
        courses: normalized.courses,
        updatedAt: new Date().toISOString(),
        updatedBy: updatedBy || 'admin',
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  static async seedDefaultCatalog(updatedBy?: string): Promise<AcademicCatalogConfig> {
    await this.saveCatalog(DEFAULT_ACADEMIC_CATALOG, updatedBy);
    return DEFAULT_ACADEMIC_CATALOG;
  }
}
