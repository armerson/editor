import { initializeApp } from "firebase/app"
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage"
import { getAnalytics } from "firebase/analytics"

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

/** True if all required Firebase config env vars are set. */
export function isFirebaseConfigured(): boolean {
  const apiKeyOk = !!firebaseConfig.apiKey
  const projectIdOk = !!firebaseConfig.projectId
  const storageBucketOk = !!firebaseConfig.storageBucket

  const ok = apiKeyOk && projectIdOk && storageBucketOk
  return ok
}

let app: ReturnType<typeof initializeApp> | null = null
let storage: ReturnType<typeof getStorage> | null = null

function getFirebaseStorage(): ReturnType<typeof getStorage> {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase is not configured. Set VITE_FIREBASE_* env variables.")
  }

  if (!app) {
    app = initializeApp(firebaseConfig)

    if (firebaseConfig.measurementId && typeof window !== "undefined") {
      try {
        getAnalytics(app)
      } catch {
        // Ignore analytics errors in local/dev environments
      }
    }
  }

  if (!storage) {
    storage = getStorage(app)
  }

  return storage
}

/**
 * Upload a file to Firebase Storage and return its download URL.
 * Path will be: media/{type}/{uniqueId}_{sanitizedFileName}
 */
export async function uploadMediaToStorage(
  type: "clips" | "music" | "badge",
  file: File,
  uniqueId: string
): Promise<string> {
  const s = getFirebaseStorage()


  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_")
  const path = `media/${type}/${uniqueId}_${safeName}`
  const storageRef = ref(s, path)

  await uploadBytes(storageRef, file, {
    contentType: file.type || undefined,
  })

  return getDownloadURL(storageRef)
}