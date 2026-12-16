import { storage } from "../../firebase";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

export class StorageService {
    /**
     * Faz upload de um arquivo para o Firebase Storage.
     * @param path Caminho no bucket (ex: 'avatars/uid.png')
     * @param file O arquivo (File ou Blob)
     * @returns URL de download pública
     */
    static async uploadFile(path: string, file: File | Blob): Promise<string> {
        try {
            const storageRef = ref(storage, path);
            const metadata = file.type ? { contentType: file.type } : undefined;
            await uploadBytes(storageRef, file, metadata);
            return await getDownloadURL(storageRef);
        } catch (error) {
            console.error("StorageService.uploadFile error:", error);
            throw error;
        }
    }
}
